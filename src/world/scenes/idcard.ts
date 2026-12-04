import { Color, ExtrudeGeometry, Group, Mesh, MeshStandardNodeMaterial, PlaneGeometry, Shape, Vector3 } from "three/webgpu";
import type { WorldContent } from "../engine";
import { Bin, makePhotoPiece, makeRedaction, makeText, tornPieces } from "../props";
import { INK, INK_FADED, type FrameContext, type Shared, type WorldScene } from "../types";
import { approach, Dealer, dealProgress, pointerOnLocalPlane } from "../util";

const W = 5.4;
const H = 3.4;

function roundedRect(w: number, h: number, r: number) {
  const s = new Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return s;
}

/**
 * Exhibit D: a student ID card found in the file. The name is scratched out
 * and the photo has been torn away; the missing piece lies next to it.
 * The card tilts toward the pointer so the lamp glints off the laminate.
 */
export function createIdCard(shared: Shared, content: WorldContent): WorldScene {
  const { renderer, camera, scene, reduceMotion, photo } = shared;
  const bin = new Bin();
  const group = new Group();
  scene.add(group);

  const card = new Group();
  group.add(card);
  const body = new Mesh(
    bin.add(new ExtrudeGeometry(roundedRect(W, H, 0.22), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 })),
    bin.add(new MeshStandardNodeMaterial({ color: new Color("#efeae0"), roughness: 0.28, metalness: 0.0 })),
  );
  body.castShadow = body.receiveShadow = true;
  card.add(body);
  const Z = 0.075;

  // header band
  const band = new Mesh(bin.add(new PlaneGeometry(W - 0.02, 0.72)), bin.add(new MeshStandardNodeMaterial({ color: new Color("#6d2a22"), roughness: 0.4 })));
  band.position.set(0, H / 2 - 0.45, Z);
  card.add(band);
  const school = makeText(shared, { bold: true, text: content.education.school.toUpperCase(), fill: "#efe6d6" });
  // a long school name shrinks so the name and the "student identification" label share the band
  const KIND = "STUDENT IDENTIFICATION";
  const kindW = (KIND.length * 38 * 0.15) / 64;
  const schoolLen = (content.education.school.length * 38) / 64;
  const schoolScale = Math.min(0.3, (W - 0.5 - 0.25 - kindW) / schoolLen);
  school.mesh.scale.setScalar(schoolScale);
  school.mesh.position.set(-W / 2 + 0.25, H / 2 - 0.55, Z + 0.003);
  const kind = makeText(shared, { text: KIND, fill: "#d9c9b0", anchor: "baseline-left" });
  kind.mesh.scale.setScalar(0.15);
  kind.mesh.position.set(-W / 2 + 0.25 + schoolLen * schoolScale + 0.25, H / 2 - 0.53, Z + 0.003);
  card.add(school.mesh, kind.mesh);

  // photo window, torn out
  const hole = new Mesh(bin.add(new PlaneGeometry(1.5, 1.85)), bin.add(new MeshStandardNodeMaterial({ color: new Color("#2b2721"), roughness: 0.8 })));
  hole.position.set(-W / 2 + 1.05, -0.3, Z);
  card.add(hole);

  // fields
  const fx0 = -W / 2 + 2.05;
  const fields = makeText(shared, {
    text: [
      "NAME",
      "",
      "PROGRAM",
      ...content.education.program.toUpperCase().split(" (").map((l, i) => (i ? `(${l}` : l)).slice(0, 2),
      "STANDING",
      content.education.year.toUpperCase(),
    ].join("\n"),
    fill: INK,
    layout: { lineHeight: 86 },
  });
  fields.mesh.scale.setScalar(0.17);
  fields.mesh.position.set(fx0, 0.62, Z + 0.003);
  card.add(fields.mesh);
  const scratch = makeRedaction(bin, 2.4, 0.22);
  scratch.mesh.position.set(fx0 + 1.2, 0.62 - (86 * 0.17) / 64 + 0.05, Z + 0.004);
  scratch.mesh.rotation.z = 0.03;
  card.add(scratch.mesh);

  // barcode
  const barMat = bin.add(new MeshStandardNodeMaterial({ color: new Color(INK), roughness: 0.6 }));
  const barGeo = bin.add(new PlaneGeometry(1, 1));
  let bx = fx0;
  let s = 3;
  while (bx < W / 2 - 0.3) {
    s = (s * 16807) % 2147483647;
    const w = 0.025 + (s % 4) * 0.018;
    const b = new Mesh(barGeo, barMat);
    b.scale.set(w, 0.42, 1);
    b.position.set(bx + w / 2, -H / 2 + 0.42, Z);
    card.add(b);
    bx += w + 0.03 + ((s >> 3) % 3) * 0.02;
  }
  const number = makeText(shared, { text: `ID ${content.caseNo.replace(/\D/g, "")}-0427`, fill: INK_FADED });
  number.mesh.scale.setScalar(0.13);
  number.mesh.position.set(fx0, -H / 2 + 0.1, Z + 0.003);
  card.add(number.mesh);

  // evidence: torn photo piece D, the one missing from the card
  const pieces = tornPieces(bin);
  const piece = makePhotoPiece(bin, pieces[3], photo, 2.3);
  piece.position.set(-2.2, -2.45, 0.06);
  piece.rotation.z = -0.35;
  group.add(piece);

  card.position.set(0.2, 0.55, 0.75);
  const dealer = new Dealer(reduceMotion);
  dealer.add(card, 0, { x: -1.5, y: 2.5, z: 6, r: 0.9 });
  dealer.add(piece, 0.35, { x: 1, y: 1.5, z: 4, r: -1 });

  const texts = [school, kind, fields, number];
  const local = new Vector3();
  let tx = 0;
  let ty = 0;

  return {
    stage: "idcard",
    async warmup() {
      for (const t of texts) await t.warmup(renderer, camera, scene);
    },
    setVisible(v) {
      group.visible = v;
    },
    update(ctx: FrameContext) {
      const { stage, dt } = ctx;
      group.position.copy(stage.center);
      group.scale.setScalar(Math.min(stage.width / 7.4, stage.height / 7.2));

      const d = dealProgress(stage.progress);
      dealer.update(d.enter, d.exit);

      let ax = 0;
      let ay = 0;
      if (pointerOnLocalPlane(group, ctx, local)) {
        ax = Math.max(-1, Math.min(1, local.x / 5));
        ay = Math.max(-1, Math.min(1, local.y / 4));
      }
      tx = approach(tx, reduceMotion ? 0 : ax, 5, dt);
      ty = approach(ty, reduceMotion ? 0 : ay, 5, dt);
      card.rotation.set(-ty * 0.2, tx * 0.24, -0.06);
    },
    dispose() {
      group.removeFromParent();
      texts.forEach((t) => t.dispose({ map: false }));
      bin.dispose();
    },
  };
}
