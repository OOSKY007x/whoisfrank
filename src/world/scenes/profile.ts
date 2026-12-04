import {
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
  PlaneGeometry,
  TorusGeometry,
  CircleGeometry,
  Vector3,
} from "three/webgpu";
import { float, length, positionWorld, smoothstep, uniform } from "three/tsl";
import { wipe } from "lettra/three";
import type { WorldContent } from "../engine";
import { Bin, makePhotoPiece, makeSheet, makeStamp, makeText, makePaperclip, tornPieces } from "../props";
import { paperTexture } from "../textures";
import { INK_FADED, type FrameContext, type Shared, type WorldScene } from "../types";
import { approach, Dealer, dealProgress, pointerOnLocalPlane, smoothstep as ss } from "../util";

const LENS_R = 0.62; // lens radius in design units
const LENS_Z = 0.9; // height above the paper

/**
 * Exhibit A: the subject profile, with words blacked out. A magnifying glass
 * follows the pointer; whatever sits under the lens is readable.
 */
export function createProfile(shared: Shared, content: WorldContent): WorldScene {
  const { renderer, camera, scene, reduceMotion, photo } = shared;
  const bin = new Bin();
  const group = new Group();
  scene.add(group);

  const sheet = makeSheet(bin, 5.2, 6.6, bin.add(paperTexture(12)));
  sheet.rotation.z = 0.025;
  group.add(sheet);
  const left = -2.25;
  const top = 2.95;

  const header = makeText(shared, { bold: true, text: "SUBJECT PROFILE" });
  header.mesh.scale.setScalar(0.34);
  header.mesh.position.set(left, top - 0.25, 0.003);
  sheet.add(header.mesh);
  const sub = makeText(shared, { text: `${content.caseNo} / EXHIBIT A`, fill: INK_FADED });
  sub.mesh.scale.setScalar(0.15);
  sub.mesh.position.set(left, top - 0.6, 0.003);
  sheet.add(sub.mesh);

  // body text with [[markers]] stripped; remember the redacted character ranges
  const ranges: [number, number][] = [];
  let plain = "";
  content.profile.split(/(\[\[.+?\]\])/g).forEach((part) => {
    if (part.startsWith("[[")) {
      const w = part.slice(2, -2);
      ranges.push([plain.length, plain.length + w.length]);
      plain += w;
    } else plain += part;
  });

  const EM = 0.19;
  const reveal = wipe({ band: 0.04, coord: undefined });
  const body = makeText(shared, {
    text: plain,
    layout: { maxWidth: (4.45 / EM) * 64, lineHeight: 104 },
    effect: reveal,
  });
  body.mesh.scale.setScalar(EM);
  body.mesh.position.set(left, top - 1.15, 0.003);
  sheet.add(body.mesh);

  // ---- redaction bars, one per line a redacted range touches ----
  // bars fade out wherever the lens is (measured on the paper plane behind the lens)
  const lensOnPaper = uniform(new Vector3(99, 99, 0));
  const lensRadius = uniform(LENS_R);
  const underLens = smoothstep(lensRadius, lensRadius.mul(0.7), length(positionWorld.xy.sub(lensOnPaper.xy)));
  const barMat = bin.add(
    new MeshStandardNodeMaterial({ color: new Color("#0c0b0a"), roughness: 0.55, transparent: true, depthWrite: false }),
  );
  barMat.opacityNode = float(1).sub(underLens.mul(0.94));
  const barGeo = bin.add(new PlaneGeometry(1, 1));
  const fs = body.layout.metrics.fontSize;
  const base = body.layout.metrics.baseline;
  const lh = body.layout.metrics.lineHeight;
  for (const [a, b] of ranges) {
    const byLine = new Map<number, { x0: number; x1: number }>();
    for (const g of body.layout.glyphs) {
      if (g.index < a || g.index >= b) continue;
      const cur = byLine.get(g.line) ?? { x0: Infinity, x1: -Infinity };
      cur.x0 = Math.min(cur.x0, g.x);
      cur.x1 = Math.max(cur.x1, g.x + g.w);
      byLine.set(g.line, cur);
    }
    byLine.forEach(({ x0, x1 }, line) => {
      const bar = new Mesh(barGeo, barMat);
      const w = (x1 - x0) / fs + 0.2;
      bar.scale.set(w, 0.92, 1);
      bar.position.set((x0 + x1) / 2 / fs, (base - (line * lh + base - 0.3 * fs)) / fs, 0.01);
      body.mesh.add(bar);
    });
  }

  // ---- evidence: torn photo piece A, clipped to the corner ----
  const pieces = tornPieces(bin);
  const piece = makePhotoPiece(bin, pieces[0], photo, 2.1);
  piece.position.set(1.75, 2.5, 0.03);
  piece.rotation.z = -0.22;
  sheet.add(piece);
  const clip = makePaperclip(bin, 0.85);
  clip.position.set(1.5, 3.05, 0.06);
  clip.rotation.z = 0.25;
  sheet.add(clip);

  const stamp = makeStamp(shared, bin, "REDACTED", 2.0);
  stamp.group.position.set(-1.05, -2.75, 0.006);
  stamp.group.rotation.z = -0.1;
  sheet.add(stamp.group);

  // ---- the magnifying glass ----
  const lens = new Group();
  const brass = bin.add(new MeshStandardNodeMaterial({ color: new Color("#a88a52"), metalness: 0.85, roughness: 0.32 }));
  const ring = new Mesh(bin.add(new TorusGeometry(LENS_R, 0.06, 14, 64)), brass);
  ring.castShadow = true;
  const glassMat = bin.add(
    new MeshStandardNodeMaterial({ color: new Color("#dfe9ea"), roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.12, side: DoubleSide }),
  );
  const glass = new Mesh(bin.add(new CircleGeometry(LENS_R, 48)), glassMat);
  const handleMat = bin.add(new MeshStandardNodeMaterial({ color: new Color("#2a1c12"), roughness: 0.6 }));
  const handle = new Mesh(bin.add(new CylinderGeometry(0.085, 0.1, 1.9, 16)), handleMat);
  handle.castShadow = true;
  // handle points down and to the right, starting at the rim
  const dir = { x: Math.cos(-0.55), y: Math.sin(-0.55) };
  const axis = Math.atan2(dir.y, dir.x) - Math.PI / 2;
  handle.position.set(dir.x * (LENS_R + 0.32 + 0.95), dir.y * (LENS_R + 0.32 + 0.95), 0);
  handle.rotation.z = axis;
  const neck = new Mesh(bin.add(new CylinderGeometry(0.06, 0.06, 0.4, 12)), brass);
  neck.position.set(dir.x * (LENS_R + 0.18), dir.y * (LENS_R + 0.18), 0);
  neck.rotation.z = axis;
  neck.castShadow = true;
  lens.add(ring, glass, handle, neck);
  lens.position.z = LENS_Z;
  group.add(lens);

  const dealer = new Dealer(reduceMotion);
  dealer.add(sheet, 0, { x: 0.8, y: 2.2, z: 5.5, r: 0.45 });
  dealer.add(lens, 0.35, { x: 2, y: -1.5, z: 6, r: -0.6 });

  const texts = [header, sub, body, stamp.text];
  const local = new Vector3();
  const lensPos = new Vector3(0.3, 0.2, LENS_Z);
  const world = new Vector3();
  let idleT = 0;

  if (reduceMotion) reveal.uniforms.wipeIn.value = 1;

  return {
    stage: "profile",
    async warmup() {
      for (const t of texts) await t.warmup(renderer, camera, scene);
    },
    setVisible(v) {
      group.visible = v;
    },
    update(ctx: FrameContext) {
      const { stage, dt } = ctx;
      group.position.copy(stage.center);
      group.scale.setScalar(Math.min(stage.width / 7.4, stage.height / 7.6));

      const d = dealProgress(stage.progress);
      dealer.update(d.enter, d.exit);
      // the text and the stamp finish before the caption fades in (~0.34), so a visitor who stops
      // as soon as the caption shows never sees a half-typed page
      if (!reduceMotion) reveal.uniforms.wipeIn.value = ss(0.2, 0.32, stage.progress);
      stamp.setOpacity(reduceMotion ? 1 : ss(0.32, 0.35, stage.progress));
      stamp.group.scale.setScalar(reduceMotion ? 1 : 1.5 - 0.5 * ss(0.32, 0.35, stage.progress));

      // lens follows the pointer over the sheet; otherwise it drifts across the redactions
      let tx: number;
      let ty: number;
      if (pointerOnLocalPlane(group, ctx, local) && Math.abs(local.x) < 3.4 && Math.abs(local.y) < 3.8) {
        tx = local.x;
        ty = local.y;
        idleT = 0;
      } else {
        idleT += reduceMotion ? 0 : dt;
        tx = -0.3 + Math.sin(idleT * 0.45) * 1.6;
        ty = 0.6 + Math.sin(idleT * 0.31) * 1.2;
      }
      lensPos.x = approach(lensPos.x, tx, 7, dt);
      lensPos.y = approach(lensPos.y, ty, 7, dt);
      lens.position.set(lensPos.x, lensPos.y, LENS_Z);
      lens.rotation.z = -0.15 + (lensPos.x / 6) * 0.2;

      // where the lens centre lands on the paper, as the camera sees it
      world.set(lensPos.x, lensPos.y, LENS_Z);
      group.localToWorld(world);
      // project from the camera through the lens centre onto the desk (z = 0)
      const cam = camera.position;
      const k = cam.z / (cam.z - world.z);
      lensOnPaper.value.set(cam.x + (world.x - cam.x) * k, cam.y + (world.y - cam.y) * k, 0);
      lensRadius.value = LENS_R * group.scale.x * k * 0.95;
    },
    dispose() {
      group.removeFromParent();
      texts.forEach((t) => t.dispose({ map: false }));
      bin.dispose();
    },
  };
}
