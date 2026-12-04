import {
  BoxGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three/webgpu";
import { emit, on } from "../bus";
import type { WorldContent } from "../engine";
import { Bin, makeSheet, makeText } from "../props";
import { paperTexture } from "../textures";
import { ADVANCE_PX, INK_FADED, type FrameContext, type Shared, type WorldScene } from "../types";
import { approach, Dealer, dealProgress, smoothstep } from "../util";

const COLS = 30;
const ROWS = 8;
const EM = 0.2;
const ROWS_OF_KEYS = ["1234567890", "QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
const KEY_GAP = 0.7;
const PRINT_Y = 1.95; // the line being typed sits here, just behind the platen

function rounded(w: number, h: number, r: number) {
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
 * Final report: a full desk typewriter, seen from above. Whatever is typed
 * into the shell is struck onto the paper: the matching key goes down, its
 * type bar swings up to the platen, the carriage steps left, and Enter throws
 * the return lever and feeds the paper up a line.
 */
export function createTypewriter(shared: Shared, content: WorldContent): WorldScene {
  const { renderer, camera, scene, reduceMotion } = shared;
  const bin = new Bin();
  const group = new Group();
  scene.add(group);
  const machine = new Group();
  group.add(machine);

  const enamel = bin.add(new MeshStandardNodeMaterial({ color: new Color("#191715"), roughness: 0.22, metalness: 0.35 }));
  const enamelMatte = bin.add(new MeshStandardNodeMaterial({ color: new Color("#22201d"), roughness: 0.55, metalness: 0.2 }));
  const chrome = bin.add(new MeshStandardNodeMaterial({ color: new Color("#d4d0c6"), metalness: 0.95, roughness: 0.18 }));
  const steel = bin.add(new MeshStandardNodeMaterial({ color: new Color("#77736b"), metalness: 0.8, roughness: 0.4 }));
  const rubber = bin.add(new MeshStandardNodeMaterial({ color: new Color("#121110"), roughness: 0.65 }));
  const ribbonMat = bin.add(new MeshStandardNodeMaterial({ color: new Color("#5a1712"), roughness: 0.6 }));
  const shadowed = (m: Mesh) => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // ---- chassis ----
  const body = shadowed(
    new Mesh(bin.add(new ExtrudeGeometry(rounded(8.8, 5.6, 0.8), { depth: 0.75, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 3 })), enamel),
  );
  body.position.set(0, -1.25, 0);
  machine.add(body);
  const deck = shadowed(
    new Mesh(bin.add(new ExtrudeGeometry(rounded(9.4, 1.9, 0.5), { depth: 0.9, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 })), enamel),
  );
  deck.position.set(0, 1.25, 0.1);
  machine.add(deck);

  // brand plate on the front apron
  const brand = makeText(shared, { bold: true, text: "DOSSIER", anchor: "ink-center", fill: "#c9a45a", lit: false });
  brand.mesh.scale.setScalar(0.26);
  brand.mesh.position.set(0, -3.75, 0.88);
  machine.add(brand.mesh);

  // ---- keyboard: four rows of round keys and a space bar ----
  const keyCap = bin.add(new CylinderGeometry(0.27, 0.27, 0.1, 28));
  const keyRing = bin.add(new TorusGeometry(0.28, 0.035, 8, 28));
  const keyStem = bin.add(new CylinderGeometry(0.03, 0.03, 0.5, 6));
  type Key = { g: Group; label: ReturnType<typeof makeText>; press: number; baseZ: number; bar: number };
  const keys = new Map<string, Key>();
  const labels: ReturnType<typeof makeText>[] = [brand];
  let barIndex = 0;
  ROWS_OF_KEYS.forEach((row, r) => {
    const y = -0.55 - r * 0.68;
    const z = 1.32 - r * 0.1;
    const xOffset = r * 0.22;
    [...row].forEach((ch, i) => {
      const g = new Group();
      const cap = shadowed(new Mesh(keyCap, enamelMatte));
      cap.rotation.x = Math.PI / 2;
      const ring = new Mesh(keyRing, chrome);
      ring.position.z = 0.02;
      const stem = new Mesh(keyStem, steel);
      stem.rotation.x = Math.PI / 2;
      stem.position.z = -0.28;
      const label = makeText(shared, { bold: true, text: ch, anchor: "ink-center", fill: "#efe8da", lit: false });
      label.mesh.scale.setScalar(0.25);
      label.mesh.position.z = 0.055;
      g.add(stem, cap, ring, label.mesh);
      g.position.set((i - (row.length - 1) / 2) * KEY_GAP + xOffset, y, z);
      machine.add(g);
      keys.set(ch, { g, label, press: 0, baseZ: z, bar: barIndex++ });
      labels.push(label);
    });
  });
  const space = new Group();
  const spaceBar = shadowed(new Mesh(bin.add(new BoxGeometry(4.2, 0.26, 0.1)), enamelMatte));
  const spaceTrim = new Mesh(bin.add(new BoxGeometry(4.3, 0.05, 0.12)), chrome);
  spaceTrim.position.y = 0.15;
  space.add(spaceBar, spaceTrim);
  space.position.set(0.35, -3.25, 0.95);
  machine.add(space);
  let spacePress = 0;

  // ---- type bar basket: a half fan of bars that swing up to the platen ----
  const barCount = barIndex;
  const barGeo = bin.add(new BoxGeometry(1.25, 0.05, 0.04));
  barGeo.translate(0.625, 0, 0);
  const fanCenter = new Vector3(0, PRINT_Y - 0.35, 0.95);
  const bars = Array.from({ length: barCount }, (_, i) => {
    const a = Math.PI + 0.25 + (i / (barCount - 1)) * (Math.PI - 0.5); // lower half circle
    const pivot = new Group();
    pivot.position.set(fanCenter.x + Math.cos(a) * 0.55, fanCenter.y + Math.sin(a) * 0.55, fanCenter.z);
    pivot.rotation.z = a;
    const swing = new Group();
    const bar = new Mesh(barGeo, steel);
    bar.castShadow = true;
    swing.add(bar);
    pivot.add(swing);
    machine.add(pivot);
    return { swing, lift: 0 };
  });
  const segment = new Mesh(bin.add(new TorusGeometry(0.55, 0.06, 8, 40, Math.PI)), chrome);
  segment.rotation.z = Math.PI;
  segment.position.copy(fanCenter);
  machine.add(segment);

  // ---- ribbon spools ----
  const spoolGeo = bin.add(new CylinderGeometry(0.62, 0.62, 0.22, 32));
  const ribbonGeo = bin.add(new CylinderGeometry(0.45, 0.45, 0.24, 32));
  for (const sx of [-2.9, 2.9]) {
    const spool = shadowed(new Mesh(spoolGeo, chrome));
    spool.rotation.x = Math.PI / 2;
    spool.position.set(sx, PRINT_Y - 1.2, 1.1);
    const wound = new Mesh(ribbonGeo, ribbonMat);
    wound.rotation.x = Math.PI / 2;
    wound.position.set(sx, PRINT_Y - 1.2, 1.13);
    machine.add(spool, wound);
  }
  const ribbon = new Mesh(bin.add(new BoxGeometry(5.8, 0.09, 0.02)), ribbonMat);
  ribbon.position.set(0, PRINT_Y - 0.62, 1.16);
  machine.add(ribbon);

  // ---- carriage: platen, knobs, return lever, paper table and the paper ----
  const carriage = new Group();
  machine.add(carriage);
  const platen = shadowed(new Mesh(bin.add(new CylinderGeometry(0.45, 0.45, 7.4, 36)), rubber));
  platen.rotation.z = Math.PI / 2;
  platen.position.set(0, PRINT_Y - 0.1, 1.5);
  const knobGeo = bin.add(new CylinderGeometry(0.52, 0.52, 0.38, 28));
  const knobL = shadowed(new Mesh(knobGeo, enamel));
  knobL.rotation.z = Math.PI / 2;
  knobL.position.set(-3.95, PRINT_Y - 0.1, 1.5);
  const knobR = knobL.clone();
  knobR.position.x = 3.95;
  const rail = new Mesh(bin.add(new CylinderGeometry(0.05, 0.05, 8.4, 10)), chrome);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(0, PRINT_Y - 0.7, 1.45);
  const bail = new Mesh(bin.add(new CylinderGeometry(0.035, 0.035, 6.4, 10)), chrome);
  bail.rotation.z = Math.PI / 2;
  bail.position.set(0, PRINT_Y - 0.52, 1.95);
  bail.castShadow = true;
  const rollerGeo = bin.add(new CylinderGeometry(0.09, 0.09, 0.28, 14));
  for (const rx of [-1.4, 1.4]) {
    const roller = new Mesh(rollerGeo, rubber);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(rx, PRINT_Y - 0.52, 1.95);
    carriage.add(roller);
  }
  const table = shadowed(new Mesh(bin.add(new BoxGeometry(6.4, 2.2, 0.06)), enamelMatte));
  table.position.set(0, PRINT_Y + 1.25, 1.05);
  table.rotation.x = -0.12;
  // the return lever, on the left
  const leverCurve = new CatmullRomCurve3([
    new Vector3(-3.75, PRINT_Y + 0.15, 1.7),
    new Vector3(-4.35, PRINT_Y - 0.2, 2.1),
    new Vector3(-4.75, PRINT_Y - 0.95, 2.2),
    new Vector3(-4.85, PRINT_Y - 1.55, 2.15),
  ]);
  const leverPivot = new Group();
  leverPivot.position.set(-3.75, PRINT_Y + 0.15, 1.7);
  const lever = shadowed(new Mesh(bin.add(new TubeGeometry(leverCurve, 40, 0.06, 10, false)), chrome));
  lever.position.set(3.75, -(PRINT_Y + 0.15), -1.7);
  const leverKnob = new Mesh(bin.add(new SphereGeometry(0.16, 16, 12)), enamel);
  leverKnob.position.set(-4.85 + 3.75, PRINT_Y - 1.55 - (PRINT_Y + 0.15), 2.15 - 1.7);
  leverPivot.add(lever, leverKnob);
  carriage.add(platen, knobL, knobR, rail, bail, table, leverPivot);

  // paper, fed through the platen and rising behind it
  const PW = 5.2;
  const PH = 7.2;
  const paperGroup = new Group();
  carriage.add(paperGroup);
  // only the part of the sheet above the platen is visible (the rest is wrapped around it),
  // so the sheet is resized every frame and its texture cropped to match
  const sheetTex = bin.add(paperTexture(77));
  const sheet = makeSheet(bin, PW, 1, sheetTex);
  sheet.castShadow = true;
  paperGroup.add(sheet);
  const texts = new Group();
  paperGroup.add(texts);
  const left = -PW / 2 + 0.45;
  const top = PH / 2 - 0.5;
  const header = makeText(shared, { bold: true, text: "FIELD REPORT" });
  header.mesh.scale.setScalar(0.32);
  header.mesh.position.set(left, top - 0.2, 0.004);
  const meta = makeText(shared, { text: `RE: CASE ${content.caseNo}\nTO: THE SUBJECT`, fill: INK_FADED, layout: { lineHeight: 84 } });
  meta.mesh.scale.setScalar(0.16);
  meta.mesh.position.set(left, top - 0.65, 0.003);
  const typed = makeText(shared, { text: " ", layout: { lineHeight: 82 } });
  typed.mesh.scale.setScalar(EM);
  const typedTop = top - 1.45;
  typed.mesh.position.set(left, typedTop, 0.003);
  texts.add(header.mesh, meta.mesh, typed.mesh);
  labels.push(header, meta, typed);

  // ---- typing ----
  const adv = (ADVANCE_PX / 64) * EM;
  const lineH = (82 / 64) * EM;
  let lines: string[] = [];
  let input = "";
  let col = 0;
  let row = 0;
  let returnT = 1;
  const fit = (s: string, keepEnd = false) => (s.length <= COLS ? s : keepEnd ? s.slice(-COLS) : s.slice(0, COLS - 1) + "-");
  const render = () => {
    const typing = fit(`> ${input}`, true);
    const history = lines.map((l) => fit(l)).slice(-(ROWS - 1));
    const all = [...history, typing];
    typed.setText(all.join("\n"));
    row = all.length - 1;
    col = typing.length;
  };
  const strike = (ch: string) => {
    if (ch === " ") {
      spacePress = 1;
      return;
    }
    const k = keys.get(ch.toUpperCase());
    if (!k) return;
    k.press = 1;
    bars[k.bar].lift = 1;
  };
  // ---- the report: typed by the machine itself when the camera arrives, then torn off ----
  const c = content.contact;
  const report = [
    "SUBJECT CAN BE REACHED AT:",
    ...(c.email ? [`EMAIL   ${c.email}`] : []),
    ...(c.github ? [`GITHUB  ${c.github.replace(/^https?:\/\//, "")}`] : []),
    ...(c.linkedin ? [`LINKED  ${c.linkedin.replace(/^https?:\/\//, "")}`] : []),
    "END OF REPORT.",
  ].map((l) => l.slice(0, COLS));
  type Phase = "waiting" | "typing" | "pause" | "tearing" | "feeding" | "open";
  let phase: Phase = "waiting";
  let phaseT = 0;
  let typedCount = 0; // characters of the report struck so far
  const reportChars = report.reduce((n, l) => n + l.length + 1, 0);
  const renderReport = () => {
    // turn the first `typedCount` characters of the report into finished lines + the line in progress
    let left = typedCount;
    const done: string[] = [];
    let current = "";
    for (const l of report) {
      if (left >= l.length + 1) {
        done.push(l);
        left -= l.length + 1;
      } else {
        current = l.slice(0, left);
        break;
      }
    }
    const all = [...done, current].slice(-ROWS);
    typed.setText(all.join("\n") || " ");
    row = all.length - 1;
    col = current.length;
  };
  const tear = new Vector3(); // extra offset of the sheet while it is pulled out / fed in
  let tearRot = 0;

  // the visitor's own typing (only once the report is torn off and a fresh sheet is in)
  let pending: { lines: string[]; input: string } | null = null;
  const applyShell = (d: { lines: string[]; input: string }) => {
    if (d.input.length > input.length) strike(d.input.slice(-1));
    else if (d.input.length === 0 && input.length > 0) returnT = 0; // Enter: throw the lever
    lines = d.lines.map((l) => l.replace(content.prompt, ">"));
    input = d.input;
    render();
  };
  const off = on("world:shell", (d) => {
    if (phase === "open") applyShell(d);
    else pending = d;
  });
  renderReport();

  const dealer = new Dealer(reduceMotion);
  dealer.add(machine, 0, { x: 0.4, y: -4, z: 4, r: -0.12 });

  const carriagePos = new Vector3();
  let fitScale = 1;

  return {
    stage: "typewriter",
    async warmup() {
      for (const t of labels) await t.warmup(renderer, camera, scene);
    },
    setVisible(v) {
      group.visible = v;
    },
    update(ctx: FrameContext) {
      const { stage, dt } = ctx;
      group.position.copy(stage.center);
      fitScale = Math.min(stage.width / 11.4, stage.height / 12.2);
      group.scale.setScalar(fitScale);
      // keep the paper and keys in frame: the machine sits slightly low
      group.position.y += 0.6 * fitScale;

      const d = dealProgress(stage.progress, [0.05, 0.4], [2, 3]);
      dealer.update(d.enter, d.exit);

      // the report sequence
      phaseT += dt;
      const go = (p: Phase) => {
        phase = p;
        phaseT = 0;
      };
      if (phase === "waiting" && stage.progress > 0.42) {
        if (reduceMotion) {
          emit("world:report-torn", {});
          lines = ["Type help and press Enter."];
          render();
          go("open");
        } else go("typing");
      } else if (phase === "typing") {
        // ~22 characters a second, with a beat at the end of each line for the carriage return
        const target = Math.min(reportChars, Math.floor(phaseT * 22));
        while (typedCount < target) {
          let k = typedCount;
          let ch = "";
          for (const l of report) {
            if (k < l.length) {
              ch = l[k];
              break;
            }
            if (k === l.length) {
              ch = "\n";
              break;
            }
            k -= l.length + 1;
          }
          typedCount++;
          if (ch === "\n") {
            returnT = 0;
            phaseT -= 0.28; // let the carriage fly back before the next line
            break;
          }
          strike(ch);
        }
        renderReport();
        if (typedCount >= reportChars) go("pause");
      } else if (phase === "pause" && phaseT > 0.7) {
        go("tearing");
      } else if (phase === "tearing") {
        // pulled up and out of the machine, then away off the top of the screen
        const t = Math.min(1, phaseT / 0.95);
        const e = t * t * (3 - 2 * t);
        tear.set(-0.6 * e, 11 * e * e + 0.8 * e, 1.6 * e);
        tearRot = 0.35 * e;
        if (t > 0.55 && phaseT - dt <= 0.95 * 0.55) emit("world:report-torn", {});
        if (t >= 1) {
          // a fresh sheet goes in
          lines = ["Type help and press Enter."];
          input = "";
          render();
          if (pending) {
            lines = pending.lines.map((l) => l.replace(content.prompt, ">"));
            input = pending.input;
            render();
            pending = null;
          }
          tear.set(0, -6, 0);
          tearRot = 0;
          go("feeding");
        }
      } else if (phase === "feeding") {
        tear.y = approach(tear.y, 0, 5, dt);
        if (Math.abs(tear.y) < 0.01) {
          tear.set(0, 0, 0);
          go("open");
        }
      }

      // the carriage moves so the next character lands on the print point
      const tx = -(left + col * adv) - 0.0;
      const ty = PRINT_Y + 0.5 - (typedTop - row * lineH);
      const rate = reduceMotion ? 60 : 16;
      carriagePos.x = approach(carriagePos.x, tx, rate, dt);
      carriagePos.y = approach(carriagePos.y, ty, rate * 0.6, dt);
      carriage.position.x = carriagePos.x;
      paperGroup.position.set(tear.x, carriagePos.y + tear.y, 1.62 + tear.z);
      paperGroup.rotation.z = tearRot;
      // the platen line, in paper coordinates: everything below it is wrapped round the platen
      // (once the sheet is pulled clear of the machine, the whole sheet shows)
      const pulledOut = phase === "tearing" && tear.y > 1.5;
      const bottom = pulledOut ? -PH / 2 : Math.max(-PH / 2, Math.min(PH / 2 - 0.5, PRINT_Y - 0.1 - carriagePos.y - tear.y));
      const visible = PH / 2 - bottom;
      sheet.scale.y = visible;
      sheet.position.y = bottom + visible / 2;
      sheetTex.repeat.y = visible / PH;
      sheetTex.offset.y = 1 - visible / PH;

      // keys and type bars
      keys.forEach((k) => {
        k.press = Math.max(0, k.press - dt * 7);
        k.g.position.z = k.baseZ - smoothstep(0, 1, k.press) * 0.16;
      });
      bars.forEach((b) => {
        b.lift = Math.max(0, b.lift - dt * 6);
        b.swing.rotation.y = -smoothstep(0, 1, b.lift) * 1.15;
      });
      spacePress = Math.max(0, spacePress - dt * 7);
      space.position.z = 0.95 - smoothstep(0, 1, spacePress) * 0.12;

      // carriage return lever swings and springs back
      returnT = Math.min(1, returnT + dt * 3);
      leverPivot.rotation.z = reduceMotion ? 0 : Math.sin(Math.PI * returnT) * 0.5;
    },
    dispose() {
      off();
      group.removeFromParent();
      labels.forEach((t) => t.dispose({ map: false }));
      bin.dispose();
    },
  };
}
