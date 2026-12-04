import { BufferAttribute, Group, Plane, Vector3, type BufferGeometry, type Object3D } from "three/webgpu";
import type { FrameContext } from "./types";

export const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1);
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
export const easeInOut = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
export const smoothstep = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
/** Frame-rate independent exponential approach. */
export const approach = (current: number, target: number, rate: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-rate * dt));

/**
 * Adds a per-vertex `glyphCenter` attribute (local XY of the glyph quad's centre).
 * Lettra lays out four vertices per glyph, so effects can act on whole letters.
 */
export function addGlyphCenters(geometry: BufferGeometry) {
  const pos = geometry.getAttribute("position");
  const centers = new Float32Array(pos.count * 2);
  for (let q = 0; q < pos.count; q += 4) {
    let cx = 0;
    let cy = 0;
    for (let v = 0; v < 4; v++) {
      cx += pos.getX(q + v) / 4;
      cy += pos.getY(q + v) / 4;
    }
    for (let v = 0; v < 4; v++) centers.set([cx, cy], (q + v) * 2);
  }
  geometry.setAttribute("glyphCenter", new BufferAttribute(centers, 2));
}

const plane = new Plane();
const normal = new Vector3();
const hit = new Vector3();

/**
 * Where the pointer ray crosses the object's local z = 0 plane, in the object's
 * local space. Returns false when there is no pointer or the ray misses.
 */
export function pointerOnLocalPlane(obj: Object3D, ctx: FrameContext, out: Vector3): boolean {
  if (!ctx.pointer) return false;
  obj.updateWorldMatrix(true, false);
  normal.set(0, 0, 1).transformDirection(obj.matrixWorld);
  plane.setFromNormalAndCoplanarPoint(normal, new Vector3().setFromMatrixPosition(obj.matrixWorld));
  const denom = plane.normal.dot(ctx.rayDir);
  if (Math.abs(denom) < 1e-6) return false;
  const t = -(ctx.rayOrigin.dot(plane.normal) + plane.constant) / denom;
  if (t < 0) return false;
  hit.copy(ctx.rayDir).multiplyScalar(t).add(ctx.rayOrigin);
  out.copy(obj.worldToLocal(hit));
  return true;
}

// ---------------------------------------------------------------------------
// "Dealing" evidence onto the desk
// ---------------------------------------------------------------------------

type DealItem = {
  outer: Group;
  pivot: Vector3;
  delay: number;
  from: { x: number; y: number; z: number; r: number };
};

/**
 * Scroll-driven transition: each registered object drops onto the desk as its
 * stage scrolls in (from above the camera, spinning slightly, landing with a
 * small settle), and is picked up and lifted away as the stage scrolls out.
 *
 * Objects keep their own coordinates: each is wrapped in a pivot pair
 * (outer at the object's position, inner at minus that), so a scene can keep
 * animating the object itself while the dealer moves the wrapper.
 */
export class Dealer {
  private items: DealItem[] = [];
  constructor(private reduceMotion: boolean) {}

  add(obj: Object3D, delay = 0, from: Partial<DealItem["from"]> = {}) {
    const parent = obj.parent;
    if (!parent) throw new Error("Dealer.add: object needs a parent");
    const pivot = obj.position.clone();
    const outer = new Group();
    const inner = new Group();
    inner.position.copy(pivot).multiplyScalar(-1);
    parent.add(outer);
    outer.add(inner);
    inner.add(obj);
    const item: DealItem = {
      outer,
      pivot,
      delay,
      from: { x: from.x ?? 0.6, y: from.y ?? 1.4, z: from.z ?? 5, r: from.r ?? 0.35 },
    };
    this.items.push(item);
    this.place(item, 1, 0);
    return outer;
  }

  /** `enter` grows from 0 (delays stagger items within it); `exit` is 0..1. */
  update(enter: number, exit: number) {
    for (const it of this.items) {
      const t = this.reduceMotion ? 1 : clamp01((enter - it.delay) / 0.55);
      this.place(it, landing(t), this.reduceMotion ? 0 : exit);
    }
  }

  private place(it: DealItem, t: number, out: number) {
    const k = 1 - t;
    const o = easeInOut(out);
    const p = it.pivot;
    // height never overshoots (that would push the object into the desk); x/y settle past and back
    it.outer.position.set(p.x + it.from.x * k - 1.2 * o, p.y + it.from.y * k + 2.6 * o, p.z + it.from.z * Math.max(k, 0) + 4.5 * o);
    it.outer.rotation.z = it.from.r * k - 0.25 * o;
    it.outer.rotation.x = 0.35 * k + 0.2 * o;
    it.outer.visible = t > 0.001 && o < 0.999;
  }
}

/** 0→1 with a soft landing: falls fast, overshoots the desk a hair, settles. */
function landing(t: number) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const c = 0.9;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
}

/** Map a stage's scroll progress to dealer enter/exit amounts. */
export function dealProgress(progress: number, enterAt = [0.06, 0.42], exitAt = [9, 10]) {
  return {
    enter: clamp01((progress - enterAt[0]) / (enterAt[1] - enterAt[0])) * 1.6,
    exit: clamp01((progress - exitAt[0]) / (exitAt[1] - exitAt[0])),
  };
}
