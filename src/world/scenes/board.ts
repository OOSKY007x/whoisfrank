import {
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
  PlaneGeometry,
  Vector3,
} from "three/webgpu";
import { on } from "../bus";
import type { WorldContent } from "../engine";
import { Bin, THREAD_R, makePhotoPiece, makePin, makeSheet, makeText, makeThreadWrap, makeYarn, threadCurve, tornPieces } from "../props";
import { corkTexture, paperTexture } from "../textures";
import { INK_FADED, STAMP, type FrameContext, type Shared, type WorldScene } from "../types";
import { approach, Dealer, dealProgress, pointerOnLocalPlane } from "../util";

const BOARD_W = 13.6;
const BOARD_H = 7.6;
const CARD_W = 2.15;
const CARD_H = 1.3;

/**
 * Exhibit B: an evidence board. Each skill is an index card; cards in the same
 * area are tied together with red string. Touch a card and it lifts while its
 * strings pull taut and glow.
 */
export function createBoard(shared: Shared, content: WorldContent): WorldScene {
  const { renderer, camera, scene, reduceMotion, photo } = shared;
  const bin = new Bin();
  const group = new Group();
  scene.add(group);

  // ---- board + frame (dealt as one piece) ----
  const frame = new Group();
  group.add(frame);
  const corkTex = bin.add(corkTexture());
  corkTex.repeat.set(3, 1.7);
  const cork = new Mesh(
    bin.add(new PlaneGeometry(BOARD_W, BOARD_H)),
    bin.add(new MeshStandardNodeMaterial({ map: corkTex, roughness: 0.95 })),
  );
  cork.receiveShadow = true;
  cork.position.z = 0.05;
  frame.add(cork);
  const wood = bin.add(new MeshStandardNodeMaterial({ color: new Color("#5a3d24"), roughness: 0.7 }));
  const rail = (w: number, h: number, x: number, y: number) => {
    const m = new Mesh(bin.add(new BoxGeometry(w, h, 0.2)), wood);
    m.position.set(x, y, 0.1);
    m.castShadow = m.receiveShadow = true;
    frame.add(m);
  };
  rail(BOARD_W + 0.5, 0.25, 0, BOARD_H / 2 + 0.12);
  rail(BOARD_W + 0.5, 0.25, 0, -BOARD_H / 2 - 0.12);
  rail(0.25, BOARD_H, BOARD_W / 2 + 0.12, 0);
  rail(0.25, BOARD_H, -BOARD_W / 2 - 0.12, 0);

  // ---- title strip ----
  const strip = makeSheet(bin, 3.6, 0.7, bin.add(paperTexture(31)));
  strip.position.set(-BOARD_W / 2 + 2.3, BOARD_H / 2 - 0.65, 0.09);
  strip.rotation.z = 0.02;
  frame.add(strip);
  const title = makeText(shared, { bold: true, text: "KNOWN SKILLS", anchor: "ink-center" });
  title.mesh.scale.setScalar(0.34);
  title.mesh.position.z = 0.003;
  strip.add(title.mesh);

  // ---- layout: areas left to right, two rows ----
  const skills = content.skills;
  const n = skills.length;
  const perRow = Math.ceil(n / 2);
  // up to 5 cards a row sit loosely; more than that close up so the row still fits on the cork
  const step = Math.min(2.55, (BOARD_W - CARD_W - 0.7) / Math.max(1, perRow - 1));
  const roomy = perRow <= 5;
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cardPaper = bin.add(paperTexture(17, "#f1ece1"));

  type Card = {
    group: Group;
    home: Vector3;
    rot: number;
    lift: number;
    pin: Vector3;
    texts: ReturnType<typeof makeText>[];
  };
  const cards: Card[] = skills.map((s, i) => {
    const row = i < perRow ? 0 : 1;
    const col = row === 0 ? i : i - perRow;
    const cols = row === 0 ? perRow : n - perRow;
    const x = (col - (cols - 1) / 2) * step + (rnd() - 0.5) * (roomy ? 0.4 : 0.15) + (roomy ? (row ? 0.6 : -0.3) : 0);
    const y = (row === 0 ? 1.05 : -2.0) + (rnd() - 0.5) * 0.5;
    const g = new Group();
    const card = makeSheet(bin, CARD_W, CARD_H, cardPaper);
    g.add(card);
    const name = makeText(shared, { bold: true, text: s.name.toUpperCase() });
    name.mesh.scale.setScalar(Math.min(0.3, (CARD_W * 0.86) / ((s.name.length * 38) / 64)));
    name.mesh.position.set(-CARD_W / 2 + 0.15, -0.02, 0.003);
    const meta = makeText(shared, {
      text: `${s.area}\n${s.level}`,
      fill: s.level === "learning" ? STAMP : INK_FADED,
      layout: { lineHeight: 84 },
    });
    meta.mesh.scale.setScalar(0.15);
    meta.mesh.position.set(-CARD_W / 2 + 0.15, -0.33, 0.003);
    card.add(name.mesh, meta.mesh);
    const pin = makePin(bin);
    pin.position.set(0, CARD_H / 2 - 0.18, 0.01);
    g.add(pin);
    const rot = (rnd() - 0.5) * 0.14;
    g.position.set(x, y, 0.09 + i * 0.002);
    g.rotation.z = rot;
    group.add(g);
    const pinWorld = new Vector3(0, CARD_H / 2 - 0.18, 0.17).applyAxisAngle(new Vector3(0, 0, 1), rot).add(g.position);
    return { group: g, home: g.position.clone(), rot, lift: 0, pin: pinWorld, texts: [name, meta] };
  });

  // ---- strings: chain each area, then link the areas ----
  const links: [number, number][] = [];
  const areas = [...new Set(skills.map((s) => s.area))];
  const firstOf: number[] = [];
  const lastOf: number[] = [];
  for (const a of areas) {
    const idx = skills.map((s, i) => (s.area === a ? i : -1)).filter((i) => i >= 0);
    firstOf.push(idx[0]);
    lastOf.push(idx[idx.length - 1]);
    for (let k = 1; k < idx.length; k++) links.push([idx[k - 1], idx[k]]);
  }
  // each area hands the string on from its last card to the next area's first, so no yarn runs back over a row
  for (let k = 1; k < firstOf.length; k++) links.push([lastOf[k - 1], firstOf[k]]);

  const stringGroup = new Group();
  group.add(stringGroup);
  const strings = links.map(([a, b]) => {
    // the board lies flat: the yarn runs pin to pin, clearing the cards, with a little slack
    const curve = threadCurve(cards[a].pin, cards[b].pin, 0.13, 0.1, a * 7 + b);
    const yarn = makeYarn(bin, curve, THREAD_R * 0.9, a * 7 + b);
    yarn.reveal(1);
    stringGroup.add(yarn.group);
    for (const end of [cards[a].pin, cards[b].pin]) {
      const wrap = makeThreadWrap(bin, yarn.mat);
      wrap.position.copy(end).setZ(end.z - 0.03);
      stringGroup.add(wrap);
    }
    return { a, b, mat: yarn.mat, glow: 0 };
  });

  // ---- evidence: torn photo piece B, pinned in the corner ----
  const pieces = tornPieces(bin);
  const piece = makePhotoPiece(bin, pieces[1], photo, 2.4);
  piece.position.set(BOARD_W / 2 - 1.4, BOARD_H / 2 - 1.7, 0.1);
  piece.rotation.z = 0.12;
  const pieceGroup = new Group();
  group.add(pieceGroup);
  pieceGroup.add(piece);
  const piecePin = makePin(bin, "#1f4e8a");
  piecePin.position.set(BOARD_W / 2 - 1.45, BOARD_H / 2 - 0.9, 0.12);
  pieceGroup.add(piecePin);

  // board first, then each card is pinned up, then the string goes on
  const dealer = new Dealer(reduceMotion);
  dealer.add(frame, 0, { x: 0, y: 3, z: 5, r: 0.12 });
  cards.forEach((c, i) => dealer.add(c.group, 0.3 + i * 0.07, { x: (i % 2 ? 1 : -1) * 0.8, y: 1.6, z: 4, r: (i % 2 ? 0.5 : -0.5) }));
  dealer.add(stringGroup, 0.4 + n * 0.07, { x: 0, y: 0, z: 1.5, r: 0 });
  dealer.add(pieceGroup, 0.5, { x: 1.5, y: 1.5, z: 4, r: 0.8 });

  // ---- interaction ----
  let hovered = -1;
  const tug = new Array(n).fill(0);
  const off = on("world:skill", ({ name }) => {
    const i = skills.findIndex((s) => s.name === name);
    if (i >= 0) tug[i] = 1.4;
  });
  const local = new Vector3();
  const texts = [title, ...cards.flatMap((c) => c.texts)];

  return {
    stage: "board",
    async warmup() {
      for (const t of texts) await t.warmup(renderer, camera, scene);
    },
    setVisible(v) {
      group.visible = v;
    },
    update(ctx: FrameContext) {
      const { stage, dt, time } = ctx;
      group.position.copy(stage.center);
      group.scale.setScalar(Math.min(stage.width / (BOARD_W + 0.8), stage.height / (BOARD_H + 0.8)));
      const d = dealProgress(stage.progress, [0.04, 0.36]);
      dealer.update(d.enter * 1.6, d.exit);

      hovered = -1;
      if (pointerOnLocalPlane(group, ctx, local)) {
        cards.forEach((c, i) => {
          if (Math.abs(local.x - c.home.x) < CARD_W / 2 && Math.abs(local.y - c.home.y) < CARD_H / 2) hovered = i;
        });
      }
      if (hovered >= 0) tug[hovered] = Math.max(tug[hovered], 1);

      // a card is "active" if hovered/tugged; its neighbours light up a little
      const active = tug.map((t) => Math.min(1, t));
      cards.forEach((c, i) => {
        tug[i] = Math.max(0, tug[i] - dt * (i === hovered ? 0 : 1.2));
        const neighbour = links.some(([a, b]) => (a === i && active[b] > 0.5) || (b === i && active[a] > 0.5));
        const target = active[i] > 0.01 ? active[i] : neighbour ? 0.35 : 0;
        c.lift = approach(c.lift, target, 9, dt);
        c.group.position.z = c.home.z + c.lift * 0.35;
        c.group.rotation.z = c.rot * (1 - c.lift * 0.8);
        c.group.scale.setScalar(1 + c.lift * 0.05);
      });
      strings.forEach((s) => {
        const on = Math.max(active[s.a], active[s.b]);
        // a pulse running along the string while it is lit
        const pulse = reduceMotion ? 1 : 0.65 + 0.35 * Math.sin(time * 9 - (s.a + s.b));
        s.glow = approach(s.glow, on * pulse, 10, dt);
        s.mat.emissiveIntensity = s.glow * 0.45;
      });
    },
    dispose() {
      off();
      group.removeFromParent();
      texts.forEach((t) => t.dispose({ map: false }));
      bin.dispose();
    },
  };
}
