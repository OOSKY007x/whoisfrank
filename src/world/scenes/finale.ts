import { Color, Group, Mesh, MeshStandardNodeMaterial, PlaneGeometry, Vector3 } from "three/webgpu";
import { scramble, wipe, composeEffects } from "lettra/three";
import type { WorldContent } from "../engine";
import { Bin, PHOTO_ASPECT, makePhotoPiece, makeSheet, makeStamp, makeText, makePaperclip, tornPieces } from "../props";
import { paperTexture } from "../textures";
import { INK_FADED, type FrameContext, type Shared, type WorldScene } from "../types";
import { Dealer, dealProgress, easeInOut, smoothstep } from "../util";

const P = 3.3; // assembled photo width
const LETTERS = ["A", "B", "C", "D", "E"];

/**
 * Exhibit E: every torn piece of the photo found along the way comes together
 * in the empty polaroid. Then the stamp, then the name. Driven entirely by
 * scroll while the stage is pinned.
 */
export function createFinale(shared: Shared, content: WorldContent): WorldScene {
  const { renderer, camera, scene, reduceMotion, photo } = shared;
  const bin = new Bin();
  const group = new Group();
  scene.add(group);

  // case sheet underneath, then the polaroid
  const sheet = makeSheet(bin, 9.4, 7.0, bin.add(paperTexture(52, "#ece6d8", true)));
  sheet.rotation.z = -0.015;
  group.add(sheet);
  const header = makeText(shared, { bold: true, text: `CASE ${content.caseNo}: IDENTIFICATION`, fill: INK_FADED });
  header.mesh.scale.setScalar(0.22);
  header.mesh.position.set(-4.4, 3.05, 0.003);
  sheet.add(header.mesh);

  const polaroid = new Group();
  polaroid.position.set(0, 0.05, 0.03);
  polaroid.rotation.z = 0.025;
  group.add(polaroid);
  const frame = makeSheet(bin, P + 0.5, P * PHOTO_ASPECT + 1.55, bin.add(paperTexture(61, "#f4f0e8")));
  frame.position.y = -0.42;
  polaroid.add(frame);
  const holeMat = bin.add(new MeshStandardNodeMaterial({ color: new Color("#14120f"), roughness: 0.7 }));
  const hole = new Mesh(bin.add(new PlaneGeometry(P, P * PHOTO_ASPECT)), holeMat);
  hole.position.z = 0.004;
  hole.receiveShadow = true;
  polaroid.add(hole);
  const clip = makePaperclip(bin, 1.1);
  clip.position.set(-P / 2 + 0.4, P * PHOTO_ASPECT * 0.5 + 0.25, 0.08);
  clip.rotation.z = 0.1;
  polaroid.add(clip);

  // the five pieces, scattered around the sheet with their exhibit labels
  const pieces = tornPieces(bin);
  const scatter = [
    { x: -5.6, y: 2.1, r: -0.5 },
    { x: 5.5, y: 2.3, r: 0.45 },
    { x: -5.9, y: -2.2, r: 0.35 },
    { x: 5.8, y: -2.0, r: -0.4 },
    { x: 0.2, y: -4.6, r: 0.6 },
  ];
  const parts = pieces.map((pc, i) => {
    const mesh = makePhotoPiece(bin, pc, photo, P);
    group.add(mesh);
    const label = makeText(shared, { text: `EXHIBIT ${LETTERS[i]}`, anchor: "ink-center", fill: "#d9cfbd" });
    label.mesh.scale.setScalar(0.22);
    label.mesh.position.set(scatter[i].x, scatter[i].y - 1.75, 0.05);
    group.add(label.mesh);
    const start = new Vector3(scatter[i].x, scatter[i].y, 0.5);
    const home = new Vector3(pc.home.x * P, pc.home.y * P, 0.03).applyAxisAngle(new Vector3(0, 0, 1), polaroid.rotation.z).add(polaroid.position);
    return { mesh, label, start, home, r: scatter[i].r };
  });

  // stamp + name
  const stamp = makeStamp(shared, bin, "SUBJECT IDENTIFIED", 3.6);
  stamp.group.position.set(1.05, -1.95, 0.2);
  stamp.group.rotation.z = -0.2;
  group.add(stamp.group);

  const typeIn = wipe({ band: 0.06 });
  const decode = scramble({ font: shared.bold.font, chars: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", rate: 14 });
  const name = makeText(shared, { bold: true, text: content.name, anchor: "ink-center", effect: composeEffects(typeIn, decode) });
  name.mesh.scale.setScalar(Math.min(0.85, (P * 0.9) / ((content.name.length * 38) / 64)));
  name.mesh.position.set(0, -(P * PHOTO_ASPECT) / 2 - 0.62, 0.006);
  polaroid.add(name.mesh);
  const note = makeText(shared, { text: "5 OF 5 EXHIBITS MATCHED", anchor: "ink-center", fill: INK_FADED, effect: typeIn });
  note.mesh.scale.setScalar(0.15);
  note.mesh.position.set(0, -(P * PHOTO_ASPECT) / 2 - 1.12, 0.006);
  polaroid.add(note.mesh);

  const dealer = new Dealer(reduceMotion);
  dealer.add(sheet, 0, { x: -0.6, y: 2.5, z: 6, r: -0.3 });
  dealer.add(polaroid, 0.2, { x: 1.2, y: 1.8, z: 5, r: 0.5 });
  // the pieces are tossed onto the desk around the file; they keep animating inside their wrappers
  parts.forEach((part, i) => {
    part.mesh.position.copy(part.start);
    dealer.add(part.mesh, 0.4 + i * 0.06, { x: 0, y: 0.8, z: 3, r: 0 });
  });

  const texts = [header, name, note, stamp.text, ...parts.map((p) => p.label)];
  const tmp = new Vector3();

  return {
    stage: "finale",
    async warmup() {
      for (const t of texts) await t.warmup(renderer, camera, scene);
    },
    setVisible(v) {
      group.visible = v;
    },
    update(ctx: FrameContext) {
      const { stage } = ctx;
      group.position.copy(stage.center);
      // on a portrait screen, zoom in on the polaroid; the scattered pieces fly in from off screen
      const portrait = stage.width < stage.height;
      group.scale.setScalar(Math.min(stage.width / (portrait ? 6.2 : 14), stage.height / 9.6));
      // the pinned stage reports negative progress while it scrolls into place
      const d = dealProgress(stage.progress, [-0.55, -0.1]);
      dealer.update(d.enter, d.exit);
      const p = reduceMotion ? (stage.progress > 0.05 ? 1 : 0) : stage.progress;

      parts.forEach((part, i) => {
        const t = easeInOut(smoothstep(0.05 + i * 0.07, 0.28 + i * 0.07, p));
        tmp.lerpVectors(part.start, part.home, t);
        tmp.z += Math.sin(Math.PI * t) * 1.3;
        part.mesh.position.copy(tmp);
        part.mesh.rotation.z = part.r * (1 - t) + polaroid.rotation.z * t;
        part.label.uniforms.opacity.value = 1 - smoothstep(0, 0.4, t);
      });

      const sk = smoothstep(0.62, 0.66, p);
      stamp.setOpacity(sk);
      stamp.group.scale.setScalar(1.6 - 0.6 * sk);

      const nk = smoothstep(0.68, 0.84, p);
      typeIn.uniforms.wipeIn.value = nk;
      typeIn.uniforms.wipeOut.value = 0;
      decode.uniforms.scramble.value = reduceMotion ? 0 : 1 - smoothstep(0.74, 0.9, p);
    },
    dispose() {
      group.removeFromParent();
      texts.forEach((t) => t.dispose({ map: false }));
      bin.dispose();
    },
  };
}
