import { DoubleSide, Group, Mesh, MeshStandardNodeMaterial, Color, PlaneGeometry, Vector3 } from "three/webgpu";
import { wipe } from "lettra/three";
import { emit, on } from "../bus";
import type { WorldContent } from "../engine";
import { Bin, makePhotoPiece, makeSheet, makeStamp, makeText, tornPieces } from "../props";
import { manilaTexture, paperTexture } from "../textures";
import { INK_FADED, type FrameContext, type Shared, type WorldScene } from "../types";
import { approach, Dealer, dealProgress, pointerOnLocalPlane, smoothstep } from "../util";

const FW = 3.7; // folder width
const FH = 4.7; // folder height
const OPEN = -Math.PI + 0.12;

/**
 * Exhibit C: case folders, one per project. The selected folder slides out of
 * the stack and its cover swings open to show the case sheet inside.
 */
export function createCases(shared: Shared, content: WorldContent): WorldScene {
  const { renderer, camera, scene, reduceMotion, photo } = shared;
  const bin = new Bin();
  const group = new Group();
  scene.add(group);
  const manila = bin.add(manilaTexture(6));
  const manilaMat = bin.add(
    new MeshStandardNodeMaterial({ color: new Color("#ffffff"), map: manila, roughness: 0.9, side: DoubleSide }),
  );
  const paper = bin.add(paperTexture(41));
  const allTexts: ReturnType<typeof makeText>[] = [];
  const stamps: ReturnType<typeof makeStamp>[] = [];

  const folders = content.projects.map((p, i) => {
    const root = new Group();
    group.add(root);

    const back = new Mesh(bin.add(new PlaneGeometry(FW, FH)), manilaMat);
    back.castShadow = back.receiveShadow = true;
    root.add(back);
    // tab with the case name, staggered along the top edge
    const tab = new Mesh(bin.add(new PlaneGeometry(1.5, 0.42)), manilaMat);
    tab.position.set(-FW / 2 + 0.95 + i * 0.95, FH / 2 + 0.2, 0);
    tab.castShadow = tab.receiveShadow = true;
    root.add(tab);
    const tabLabel = makeText(shared, { bold: true, text: p.name.toUpperCase().slice(0, 9), anchor: "ink-center" });
    tabLabel.mesh.scale.setScalar(0.17);
    tabLabel.mesh.position.set(0, -0.02, 0.003);
    tab.add(tabLabel.mesh);

    // the case sheet inside
    const sheet = makeSheet(bin, FW - 0.4, FH - 0.4, paper);
    sheet.position.z = 0.01;
    root.add(sheet);
    const L = -(FW - 0.4) / 2 + 0.25;
    const T = (FH - 0.4) / 2 - 0.3;
    const fx = wipe({ band: 0.05 });
    const header = makeText(shared, { text: `CASE ${String(i + 1).padStart(2, "0")} / ${content.caseNo}`, fill: INK_FADED, effect: fx });
    header.mesh.scale.setScalar(0.14);
    header.mesh.position.set(L, T - 0.05, 0.003);
    const name = makeText(shared, { bold: true, text: p.name.toUpperCase(), effect: fx });
    name.mesh.scale.setScalar(Math.min(0.46, (FW - 0.9) / ((p.name.length * 38) / 64)));
    name.mesh.position.set(L, T - 0.62, 0.003);
    const EM = 0.16;
    const summary = makeText(shared, { text: p.summary, layout: { maxWidth: ((FW - 0.9) / EM) * 64, lineHeight: 100 }, effect: fx });
    summary.mesh.scale.setScalar(EM);
    summary.mesh.position.set(L, T - 1.15, 0.003);
    const stack = makeText(shared, { text: `EVIDENCE: ${p.stack}`, fill: INK_FADED, layout: { maxWidth: ((FW - 0.9) / 0.13) * 64 }, effect: fx });
    stack.mesh.scale.setScalar(0.13);
    stack.mesh.position.set(L, -FH / 2 + 1.05, 0.003);
    sheet.add(header.mesh, name.mesh, summary.mesh, stack.mesh);
    allTexts.push(tabLabel, header, name, summary, stack);

    let stamp: ReturnType<typeof makeStamp> | null = null;
    if (p.closed) {
      stamp = makeStamp(shared, bin, "CASE CLOSED", 2.2);
      stamp.group.position.set(0.35, -FH / 2 + 0.55, 0.006);
      stamp.group.rotation.z = 0.16;
      sheet.add(stamp.group);
      stamps.push(stamp);
      allTexts.push(stamp.text);
    }

    // cover: hinged on the left edge
    const hinge = new Group();
    hinge.position.set(-FW / 2, 0, 0.03);
    const cover = new Mesh(bin.add(new PlaneGeometry(FW, FH)), manilaMat);
    cover.position.x = FW / 2;
    cover.castShadow = cover.receiveShadow = true;
    hinge.add(cover);
    root.add(hinge);
    const coverLabel = makeText(shared, { bold: true, text: `CASE ${String(i + 1).padStart(2, "0")}`, anchor: "ink-center", fill: "#5b4524" });
    coverLabel.mesh.scale.setScalar(0.42);
    coverLabel.mesh.position.set(0, 0.6, 0.003);
    cover.add(coverLabel.mesh);
    allTexts.push(coverLabel);

    return { root, hinge, fx, stamp, pos: new Vector3(), angle: 0, stampT: 0 };
  });

  // evidence: torn photo piece C lying beside the stack
  const pieces = tornPieces(bin);
  const piece = makePhotoPiece(bin, pieces[2], photo, 2.2);
  piece.position.set(3.1, -2.35, 0.05);
  piece.rotation.z = 0.3;
  group.add(piece);

  const dealer = new Dealer(reduceMotion);
  folders.forEach((f, i) => dealer.add(f.root, i * 0.14, { x: -1.2 + i * 0.4, y: 2.2, z: 5, r: 0.45 - i * 0.2 }));
  dealer.add(piece, 0.5, { x: 1.4, y: -1.2, z: 4, r: -0.8 });

  let selected = 0;
  let revealed = false;
  const off = on("world:project", ({ index }) => {
    selected = index;
  });

  // place everything at its resting pose before the first frame
  const pose = (i: number) => {
    if (i === selected) return { x: 0.95, y: 0.1, z: 0.3, r: -0.03 };
    const k = [...folders.keys()].filter((j) => j !== selected).indexOf(i);
    return { x: 2.6 + k * 0.35, y: -0.55 - k * 0.3, z: 0.04 + k * 0.05, r: 0.08 + k * 0.05 };
  };
  folders.forEach((f, i) => {
    const p = pose(i);
    f.pos.set(p.x, p.y, p.z);
  });

  const local = new Vector3();
  let wasPressed = false;

  return {
    stage: "cases",
    async warmup() {
      for (const t of allTexts) await t.warmup(renderer, camera, scene);
    },
    setVisible(v) {
      group.visible = v;
    },
    update(ctx: FrameContext) {
      const { stage, dt } = ctx;
      group.position.copy(stage.center);
      group.scale.setScalar(Math.min(stage.width / 10.4, stage.height / 7.9));
      const d = dealProgress(stage.progress);
      dealer.update(d.enter, d.exit);
      if (stage.progress > 0.38) revealed = true;

      // click a folder in the stack to open it; click the open one to move to the next case
      if (ctx.pressed && !wasPressed && stage.visible && pointerOnLocalPlane(group, ctx, local)) {
        const hit = (i: number) =>
          Math.abs(local.x - folders[i].pos.x) < FW / 2 && Math.abs(local.y - folders[i].pos.y) < FH / 2 + 0.4;
        const before = selected;
        if (hit(selected)) {
          selected = (selected + 1) % folders.length;
        } else {
          // closed folders peek out to the right of the open one; the nearest visible one wins
          const others = folders.map((_, i) => i).filter((i) => i !== selected && hit(i));
          if (others.length) selected = others[0];
        }
        // tell the caption which case is open so it can link to it
        if (selected !== before) emit("world:project", { index: selected });
      }
      wasPressed = ctx.pressed;

      folders.forEach((f, i) => {
        const p = pose(i);
        const rate = reduceMotion ? 60 : 6;
        f.pos.x = approach(f.pos.x, p.x, rate, dt);
        f.pos.y = approach(f.pos.y, p.y, rate, dt);
        f.pos.z = approach(f.pos.z, p.z, rate, dt);
        f.root.position.copy(f.pos);
        f.root.rotation.z = approach(f.root.rotation.z, p.r, rate, dt);
        // open only once it has arrived in front
        const arrived = Math.abs(f.pos.x - p.x) + Math.abs(f.pos.y - p.y) < 0.15;
        const target = i === selected && arrived && revealed ? OPEN : 0;
        f.angle = approach(f.angle, target, reduceMotion ? 60 : 5, dt);
        f.hinge.rotation.y = f.angle;
        const openness = f.angle / OPEN;
        f.fx.uniforms.wipeIn.value = reduceMotion ? 1 : smoothstep(0.5, 0.95, openness);
        f.fx.uniforms.wipeOut.value = 0;
        if (f.stamp) {
          f.stampT = openness > 0.95 ? f.stampT + dt : 0;
          const k = reduceMotion ? 1 : smoothstep(0.25, 0.4, f.stampT);
          f.stamp.setOpacity(k);
          f.stamp.group.scale.setScalar(1.5 - 0.5 * k);
        }
      });
    },
    dispose() {
      off();
      group.removeFromParent();
      allTexts.forEach((t) => t.dispose({ map: false }));
      bin.dispose();
    },
  };
}
