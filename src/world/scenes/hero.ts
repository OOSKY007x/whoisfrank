import { Color, Group, Mesh, MeshStandardNodeMaterial, PlaneGeometry } from "three/webgpu";
import { wipe } from "lettra/three";
import { on } from "../bus";
import type { WorldContent } from "../engine";
import { Bin, makePaperclip, makeRedaction, makeSheet, makeStamp, makeText } from "../props";
import { manilaTexture, paperTexture } from "../textures";
import { ADVANCE_PX, INK_FADED, type FrameContext, type Shared, type WorldScene } from "../types";
import { Dealer, easeOut, smoothstep } from "../util";

const EM = ADVANCE_PX / 64; // advance of one character, in em

/**
 * Hero: a case file on the desk. The subject is unidentified: the name is
 * blacked out and the photo is missing. The headline types itself, then the
 * CONFIDENTIAL stamp comes down.
 */
export function createHero(shared: Shared, content: WorldContent): WorldScene {
  const { renderer, camera, scene, reduceMotion } = shared;
  const bin = new Bin();
  const group = new Group();
  scene.add(group);

  // folder + sheet
  const folderTex = bin.add(manilaTexture(5));
  const folder = makeSheet(bin, 7.6, 5.3, folderTex);
  folder.position.set(0.35, -0.08, 0);
  folder.rotation.z = 0.035;
  group.add(folder);

  const paperTex = bin.add(paperTexture(3, "#ece6d8", true));
  const sheet = makeSheet(bin, 6.8, 4.7, paperTex);
  sheet.position.set(0, 0, 0.015);
  sheet.rotation.z = -0.02;
  group.add(sheet);

  const left = -3.05;
  const top = 2.0;

  const header = makeText(shared, { bold: true, text: `CASE FILE ${content.caseNo}`, fill: INK_FADED });
  header.mesh.scale.setScalar(0.2);
  header.mesh.position.set(left, top - 0.1, 0.003);
  sheet.add(header.mesh);

  const typeIn = wipe({ band: 0.08 });
  const headline = makeText(shared, { bold: true, text: "UNIDENTIFIED", effect: typeIn });
  headline.mesh.scale.setScalar(0.72);
  headline.mesh.position.set(left - 0.03, top - 0.95, 0.003);
  sheet.add(headline.mesh);

  const infoIn = wipe({ band: 0.05 });
  const infoEm = 0.19;
  const opened = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();
  const infoLines = (count: number) =>
    [
      "SUBJECT   ",
      "STATUS    OPEN, UNDER INVESTIGATION",
      `EVIDENCE  ${count} OF 5 EXHIBITS EXAMINED`,
      `OPENED    ${opened}`,
    ].join("\n");
  const info = makeText(shared, { text: infoLines(0), effect: infoIn, layout: { lineHeight: 92 } });
  info.mesh.scale.setScalar(infoEm);
  info.mesh.position.set(left, top - 1.6, 0.003);
  sheet.add(info.mesh);

  // the subject's name is blacked out
  const bar = makeRedaction(bin, 9 * EM * infoEm, 0.85 * infoEm);
  bar.mesh.position.set(left + 10 * EM * infoEm + (9 * EM * infoEm) / 2, top - 1.6 + 0.3 * infoEm, 0.004);
  sheet.add(bar.mesh);

  // polaroid with the photo missing
  const polaroid = new Group();
  polaroid.position.set(2.1, -0.45, 0.03);
  polaroid.rotation.z = 0.09;
  sheet.add(polaroid);
  const frameTex = bin.add(paperTexture(8, "#f3efe6"));
  const frame = makeSheet(bin, 2.0, 2.45, frameTex);
  polaroid.add(frame);
  const holeMat = bin.add(new MeshStandardNodeMaterial({ color: new Color("#14120f"), roughness: 0.6 }));
  const hole = new Mesh(bin.add(new PlaneGeometry(1.72, 1.8)), holeMat);
  hole.position.set(0, 0.2, 0.003);
  hole.receiveShadow = true;
  polaroid.add(hole);
  const question = makeText(shared, { bold: true, text: "?", anchor: "ink-center", fill: "#7a7264" });
  question.mesh.scale.setScalar(1.3);
  question.mesh.position.set(0, 0.2, 0.006);
  polaroid.add(question.mesh);
  const caption = makeText(shared, { text: "PHOTO NOT ON FILE", anchor: "ink-center", fill: INK_FADED });
  caption.mesh.scale.setScalar(0.13);
  caption.mesh.position.set(0, -0.98, 0.006);
  polaroid.add(caption.mesh);
  const clip = makePaperclip(bin, 0.95);
  clip.position.set(-0.55, 1.12, 0.03);
  clip.rotation.z = -0.12;
  polaroid.add(clip);

  // the stamp
  const stamp = makeStamp(shared, bin, "CONFIDENTIAL", 3.1);
  const stampHome = { x: -1.35, y: -1.55, r: 0.13 };
  stamp.group.position.set(stampHome.x, stampHome.y, 0.006);
  stamp.group.rotation.z = stampHome.r;
  sheet.add(stamp.group);

  // the file is dealt onto the desk when the page opens, and picked up as you scroll away
  const dealer = new Dealer(reduceMotion);
  dealer.add(folder, 0, { x: -0.6, y: 1.6, z: 5, r: -0.35 });
  dealer.add(sheet, 0.2, { x: 0.8, y: 1.8, z: 5.5, r: 0.4 });
  dealer.add(polaroid, 0.55, { x: 1.4, y: 1.2, z: 4, r: 0.7 });

  const offEvidence = on("world:evidence", ({ count }) => info.setText(infoLines(count)));

  let start = -1;
  if (reduceMotion) {
    typeIn.uniforms.wipeIn.value = 1;
    infoIn.uniforms.wipeIn.value = 1;
    stamp.setOpacity(1);
  } else {
    typeIn.uniforms.wipeIn.value = 0;
    infoIn.uniforms.wipeIn.value = 0;
    stamp.setOpacity(0);
  }

  const texts = [header, headline, info, question, caption, stamp.text];

  return {
    stage: "hero",
    async warmup() {
      for (const t of texts) await t.warmup(renderer, camera, scene);
    },
    setVisible(v) {
      group.visible = v;
    },
    update(ctx: FrameContext) {
      const { stage } = ctx;
      group.position.copy(stage.center);
      // portrait screens: zoom in until the sheet nearly fills the width
      const s = Math.min(stage.width / (stage.width < stage.height ? 7.4 : 13.5), stage.height / 8.2);
      group.scale.setScalar(s);
      // on narrow screens the file sits a little lower so the headline clears the top bar
      group.position.y += stage.width < stage.height ? -stage.height * 0.04 : stage.height * 0.03;

      if (start < 0) start = ctx.time;
      const t = ctx.time - start;
      dealer.update(((t - 0.1) / 0.9) * 1.6, 0);
      if (reduceMotion) return;
      typeIn.uniforms.wipeIn.value = smoothstep(1.0, 2.0, t);
      infoIn.uniforms.wipeIn.value = smoothstep(1.8, 2.7, t);

      // the stamp comes down hard at 2.9s
      const k = (t - 2.9) / 0.14;
      if (k < 0) {
        stamp.setOpacity(0);
      } else {
        const e = easeOut(k);
        stamp.group.scale.setScalar(1.7 - 0.7 * e);
        stamp.setOpacity(Math.min(1, k * 1.4));
        // a small jolt in the sheet as it lands
        const jolt = k > 1 ? Math.exp(-(t - 3.04) * 18) * Math.sin((t - 3.04) * 70) * 0.025 : 0;
        sheet.position.y = jolt;
      }
    },
    dispose() {
      offEvidence();
      group.removeFromParent();
      texts.forEach((t) => t.dispose({ map: false }));
      bin.dispose();
    },
  };
}
