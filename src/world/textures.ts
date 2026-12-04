import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three/webgpu";

/** Small seeded PRNG so every visit draws the same paper. */
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d")! };
}

function finish(c: HTMLCanvasElement, repeat = false) {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Off-white paper: fibres, faint blotches, slightly darker edges, optional coffee ring. */
export function paperTexture(seed = 1, base = "#ece6d8", ring = false) {
  const { c, g } = canvas(1024, 1024);
  const r = rng(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 40; i++) {
    const x = r() * 1024;
    const y = r() * 1024;
    const rad = 60 + r() * 220;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, `rgba(120,95,60,${0.025 + r() * 0.03})`);
    grad.addColorStop(1, "rgba(120,95,60,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 1024, 1024);
  }
  for (let i = 0; i < 2600; i++) {
    g.strokeStyle = r() > 0.5 ? "rgba(255,255,255,0.18)" : "rgba(90,70,40,0.07)";
    g.lineWidth = 0.6 + r();
    const x = r() * 1024;
    const y = r() * 1024;
    const a = r() * Math.PI;
    const len = 3 + r() * 14;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  const edge = g.createRadialGradient(512, 512, 380, 512, 512, 760);
  edge.addColorStop(0, "rgba(80,60,30,0)");
  edge.addColorStop(1, "rgba(80,60,30,0.28)");
  g.fillStyle = edge;
  g.fillRect(0, 0, 1024, 1024);
  if (ring) {
    g.strokeStyle = "rgba(110,70,30,0.22)";
    g.lineWidth = 9;
    g.beginPath();
    g.arc(790, 820, 120, 0.3, Math.PI * 1.85);
    g.stroke();
    g.strokeStyle = "rgba(110,70,30,0.1)";
    g.lineWidth = 22;
    g.beginPath();
    g.arc(790, 820, 112, 0.1, Math.PI * 1.2);
    g.stroke();
  }
  return finish(c);
}

/** Dark wooden desk, tileable vertically. */
export function deskTexture() {
  const { c, g } = canvas(1024, 1024);
  const r = rng(9);
  g.fillStyle = "#3a2e22";
  g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 260; i++) {
    const x = r() * 1024;
    const w = 1 + r() * 4;
    const light = r() > 0.5;
    g.strokeStyle = light ? `rgba(120,90,60,${0.05 + r() * 0.08})` : `rgba(0,0,0,${0.1 + r() * 0.2})`;
    g.lineWidth = w;
    g.beginPath();
    for (let y = -10; y <= 1034; y += 16) {
      const dx = Math.sin((y / 1024) * Math.PI * 2 * (1 + (i % 3))) * 6 + Math.sin(y * 0.05 + i) * 1.5;
      if (y < 0) g.moveTo(x + dx, y);
      else g.lineTo(x + dx, y);
    }
    g.stroke();
  }
  // plank seams
  for (const x of [0, 340, 690]) {
    g.fillStyle = "rgba(0,0,0,0.55)";
    g.fillRect(x, 0, 4, 1024);
  }
  return finish(c, true);
}

/** Cork board speckle. */
export function corkTexture() {
  const { c, g } = canvas(1024, 1024);
  const r = rng(4);
  g.fillStyle = "#8a6a45";
  g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 26000; i++) {
    const v = r();
    g.fillStyle = v > 0.6 ? `rgba(60,40,20,${0.25 + r() * 0.35})` : `rgba(200,160,110,${0.15 + r() * 0.3})`;
    const s = 1 + r() * 3.5;
    g.fillRect(r() * 1024, r() * 1024, s, s);
  }
  return finish(c, true);
}

/** Manila folder card. */
export function manilaTexture(seed = 2) {
  return paperTexture(seed, "#b9a173");
}
