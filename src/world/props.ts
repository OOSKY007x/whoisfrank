import {
  CatmullRomCurve3,
  Color,
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  CylinderGeometry,
  TubeGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  type Texture,
} from "three/webgpu";
import { float, floor, fract, hash, max, positionLocal, smoothstep, step, uv, vec3 } from "three/tsl";
import {
  composeEffects,
  createText,
  type ColorNode,
  type FloatNode,
  type TextAnchor,
  type TextEffect,
  type TextHandle,
} from "lettra/three";
import { INK, STAMP, type Shared } from "./types";

type LayoutOptions = NonNullable<Parameters<typeof createText>[0]["layout"]>;

type Disposable = { dispose(): void };

/** Collects geometries/materials so a scene can release everything in one call. */
export class Bin {
  private items: Disposable[] = [];
  add<T extends Disposable>(item: T): T {
    this.items.push(item);
    return item;
  }
  dispose() {
    this.items.forEach((i) => i.dispose());
    this.items = [];
  }
}

export type TextOpts = {
  bold?: boolean;
  text: string;
  layout?: LayoutOptions;
  anchor?: TextAnchor;
  fill?: string;
  effect?: TextEffect;
  /** Darken with distance from the flashlight beam (default true). */
  lit?: boolean;
};

/**
 * Lettra text in Courier Prime with the torch shading spliced in, so ink in
 * the dark corners of the desk is dim and ink under the beam is crisp.
 */
export function makeText(shared: Shared, o: TextOpts): TextHandle<TextEffect> {
  const pair = o.bold ? shared.bold : shared.regular;
  const effects: TextEffect[] = [];
  if (o.effect) effects.push(o.effect);
  if (o.lit !== false) {
    effects.push({
      uniforms: {},
      stages: { color: (prev) => prev.mul(shared.torch.textLight as unknown as FloatNode) as unknown as ColorNode },
    });
  }
  const effect = effects.length ? (composeEffects(...effects) as TextEffect) : undefined;
  return createText({
    font: pair.font,
    map: pair.map,
    text: o.text,
    layout: o.layout,
    geometry: { anchor: o.anchor ?? "baseline-left" },
    material: { fill: o.fill ?? INK, effect },
  }) as TextHandle<TextEffect>;
}

/** World units per baked px for a mesh scaled to `scale`. */
export const worldPerPx = (t: TextHandle<TextEffect>) => t.mesh.scale.x / t.layout.metrics.fontSize;

/** Mottled rubber-stamp ink: erodes the glyph edges with noise. */
export function stampInk(amount = 0.42): TextEffect {
  return {
    uniforms: {},
    stages: {
      erosion: (prev) =>
        max(prev, hash(positionLocal.x.mul(173.1).add(positionLocal.y.mul(911.7))).mul(amount)) as unknown as FloatNode,
    },
  };
}

/** A sheet of paper lying on the desk. Faces +z. */
export function makeSheet(bin: Bin, w: number, h: number, map: Texture) {
  // the texture already carries the paper colour; tinting again would darken it
  const mat = bin.add(new MeshStandardNodeMaterial({ color: new Color("#ffffff"), map, roughness: 0.92 }));
  const geo = bin.add(new PlaneGeometry(w, h));
  const mesh = new Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Black redaction bar, slightly raised and glossier than paper. */
export function makeRedaction(bin: Bin, w: number, h: number) {
  const mat = bin.add(new MeshStandardNodeMaterial({ color: new Color("#0c0b0a"), roughness: 0.55 }));
  const geo = bin.add(new PlaneGeometry(w, h));
  const mesh = new Mesh(geo, mat);
  mesh.receiveShadow = true;
  return { mesh, mat };
}

/** Rectangular stamp outline (a ring shape), red ink. */
export function makeStampFrame(bin: Bin, w: number, h: number, thickness: number) {
  const outer = new Shape();
  outer.moveTo(-w / 2, -h / 2);
  outer.lineTo(w / 2, -h / 2);
  outer.lineTo(w / 2, h / 2);
  outer.lineTo(-w / 2, h / 2);
  outer.lineTo(-w / 2, -h / 2);
  const hole = new Shape();
  const iw = w / 2 - thickness;
  const ih = h / 2 - thickness;
  hole.moveTo(-iw, -ih);
  hole.lineTo(-iw, ih);
  hole.lineTo(iw, ih);
  hole.lineTo(iw, -ih);
  hole.lineTo(-iw, -ih);
  outer.holes.push(hole);
  const mat = bin.add(new MeshBasicNodeMaterial({ color: new Color(STAMP), transparent: true, opacity: 0.85, depthWrite: false }));
  const geo = bin.add(new ShapeGeometry(outer));
  return { mesh: new Mesh(geo, mat), mat };
}

/** Red-ink stamp: frame + worn bold text. Returns a group with a settable opacity. */
export function makeStamp(shared: Shared, bin: Bin, label: string, width: number) {
  const group = new Group();
  const text = makeText(shared, {
    bold: true,
    text: label,
    anchor: "ink-center",
    fill: STAMP,
    effect: stampInk(0.38),
    lit: true,
  });
  const em = text.layout.width / text.layout.metrics.fontSize || 1;
  text.mesh.scale.setScalar((width * 0.82) / em);
  text.mesh.position.z = 0.004;
  const frameH = (text.layout.height / text.layout.metrics.fontSize) * text.mesh.scale.x * 1.9;
  const frame = makeStampFrame(bin, width, frameH, frameH * 0.09);
  frame.mesh.position.z = 0.003;
  group.add(frame.mesh, text.mesh);
  return {
    group,
    text,
    setOpacity(o: number) {
      frame.mat.opacity = 0.85 * o;
      text.uniforms.opacity.value = o;
    },
    dispose() {
      text.dispose({ map: false });
    },
  };
}

/** A steel paperclip lying on the desk, long axis along y. */
export function makePaperclip(bin: Bin, length = 0.9) {
  const w = length * 0.22;
  const pts = [
    [w * 0.5, -length * 0.3],
    [w * 0.5, length * 0.38],
    [0, length * 0.5],
    [-w * 0.5, length * 0.38],
    [-w * 0.5, -length * 0.42],
    [0, -length * 0.5],
    [w * 0.75, -length * 0.42],
    [w * 0.75, length * 0.28],
  ].map(([x, y]) => new Vector3(x, y, 0));
  const curve = new CatmullRomCurve3(pts, false, "catmullrom", 0.3);
  const geo = bin.add(new TubeGeometry(curve, 80, length * 0.018, 8, false));
  const mat = bin.add(new MeshStandardNodeMaterial({ color: new Color("#b9b6ae"), metalness: 0.9, roughness: 0.3 }));
  const mesh = new Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

/** Push pin: a red head on a short steel needle. */
export function makePin(bin: Bin, color = "#a8231a") {
  const g = new Group();
  const headGeo = bin.add(new SphereGeometry(0.09, 16, 12));
  const headMat = bin.add(new MeshStandardNodeMaterial({ color: new Color(color), roughness: 0.35 }));
  const head = new Mesh(headGeo, headMat);
  head.position.z = 0.16;
  head.scale.z = 0.8;
  const needleGeo = bin.add(new CylinderGeometry(0.012, 0.012, 0.16, 6));
  const needleMat = bin.add(new MeshStandardNodeMaterial({ color: new Color("#cfcac0"), metalness: 0.9, roughness: 0.3 }));
  const needle = new Mesh(needleGeo, needleMat);
  needle.rotation.x = Math.PI / 2;
  needle.position.z = 0.08;
  head.castShadow = needle.castShadow = true;
  g.add(head, needle);
  return g;
}

// ---------------------------------------------------------------------------
// Torn photo pieces
// ---------------------------------------------------------------------------

export const PHOTO_ASPECT = 1.25; // height / width of the photo

/**
 * Five torn pieces that tile the unit photo (x 0..1, y 0..1). Each geometry is
 * centred on its own centroid; `home` is where that centroid sits in the photo.
 */
export function tornPieces(bin: Bin) {
  const r = (() => {
    let s = 21;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  })();
  const jag = (a: number) => (r() - 0.5) * a;
  // the tears are placed through the face, so no single piece gives the subject away:
  // the horizontal tear runs across the eyes, the top split goes down the middle of the
  // forehead, and the two lower splits cut either side of the nose
  const TEAR_Y = 0.46; // eye level in a head-and-shoulders portrait
  const H = Array.from({ length: 11 }, (_, i) => new Vector2(i / 10, i === 0 || i === 10 ? TEAR_Y : TEAR_Y + jag(0.07)));
  // vertical tears: from a point on H up (top) or down (bottom) to the edge
  const vertical = (start: Vector2, toY: number) => {
    const pts: Vector2[] = [start.clone()];
    const steps = 5;
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const y = start.y + (toY - start.y) * t;
      pts.push(new Vector2(start.x + (k === steps ? jag(0.04) : jag(0.06)), y));
    }
    return pts;
  };
  const I1 = 5; // top split
  const I2 = 4; // lower-left split
  const I3 = 6; // lower-right split
  const V1 = vertical(H[I1], 1);
  const V2 = vertical(H[I2], 0);
  const V3 = vertical(H[I3], 0);
  const rev = <T>(a: T[]) => [...a].reverse();

  const polys: Vector2[][] = [
    // 0 top-left
    [...H.slice(0, I1 + 1), ...V1.slice(1), new Vector2(0, 1)],
    // 1 top-right
    [...H.slice(I1), new Vector2(1, 1), ...rev(V1).slice(0, -1)],
    // 2 bottom-left
    [new Vector2(0, 0), ...rev(V2), ...rev(H.slice(0, I2))],
    // 3 bottom-middle
    [...rev(V2).slice(0, 1), ...rev(V3).slice(0, 1), ...rev(V3).slice(1), ...rev(H.slice(I2, I3)), ...V2.slice(1, -1)],
    // 4 bottom-right
    [...rev(V3).slice(0, 1), new Vector2(1, 0), ...rev(H.slice(I3)), ...V3.slice(1, -1)],
  ];

  return polys.map((poly) => {
    const shape = new Shape(poly);
    const geo = bin.add(new ShapeGeometry(shape));
    // ShapeGeometry's UVs are its xy, which already match the unit photo
    geo.computeBoundingBox();
    const c = new Vector2();
    poly.forEach((p) => c.add(p));
    c.divideScalar(poly.length);
    geo.translate(-c.x, -c.y, 0);
    // stretch to the photo's aspect after UVs are fixed
    geo.scale(1, PHOTO_ASPECT, 1);
    return { geometry: geo, home: new Vector2(c.x - 0.5, (c.y - 0.5) * PHOTO_ASPECT) };
  });
}

/** One torn photo piece with a pale paper rim behind it. Width of the full photo = `size`. */
export function makePhotoPiece(
  bin: Bin,
  piece: ReturnType<typeof tornPieces>[number],
  photo: Texture,
  size: number,
) {
  const g = new Group();
  const mat = bin.add(new MeshStandardNodeMaterial({ map: photo, roughness: 0.45 }));
  const mesh = new Mesh(piece.geometry, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const rimMat = bin.add(new MeshStandardNodeMaterial({ color: new Color("#e9e2d2"), roughness: 0.9 }));
  const rim = new Mesh(piece.geometry, rimMat);
  rim.scale.setScalar(1.035);
  rim.position.z = -0.002;
  rim.castShadow = true;
  g.add(rim, mesh);
  g.scale.setScalar(size);
  return g;
}

// ---------------------------------------------------------------------------
// Red string
// ---------------------------------------------------------------------------

/** Radius of the yarn core, in world units (paper is ~7 units across, so ~1.3 mm). */
export const THREAD_R = 0.042;

/**
 * Cotton yarn: two plies twisted round each other with deep grooves between
 * them, fibre-level colour variation, and a dead-matte finish. `length` is the
 * tube's length in world units, so the twist pitch is the same on every piece.
 */
export function makeThreadMaterial(bin: Bin, length: number) {
  const mat = bin.add(
    new MeshStandardNodeMaterial({ roughness: 0.96, metalness: 0, emissive: new Color("#ff2a14"), emissiveIntensity: 0 }),
  );
  const along = uv().x.mul(length / 0.16); // one full twist every ~5 mm
  const around = uv().y;
  const ply = fract(along.add(around).mul(2)); // two plies
  // a ply is lit across its crown and falls into shadow at the grooves
  const crown = ply.sub(0.5).abs().mul(2).oneMinus();
  const shade = smoothstep(0, 0.55, crown).mul(0.75).add(0.25);
  // fine fibres running with the twist
  const fibre = hash(floor(along.add(around).mul(2).mul(14)).add(floor(uv().x.mul(length * 60)).mul(0.013)));
  const base = vec3(0.36, 0.045, 0.035); // dyed cotton, linear space
  mat.colorNode = base.mul(shade).mul(fibre.mul(0.35).add(0.82));
  return mat;
}

/**
 * The loose fibres that make yarn look soft: a slightly bigger tube that is
 * mostly cut away, leaving short streaks along the twist. Two of these at
 * different radii read as a fuzzy halo.
 */
export function makeFuzzMaterial(bin: Bin, length: number, density: number, seed: number) {
  const mat = bin.add(new MeshStandardNodeMaterial({ roughness: 1, metalness: 0, transparent: false }));
  const along = uv().x.mul(length / 0.16);
  const twist = along.add(uv().y).mul(2);
  // cells long along the twist and thin around it: each one is a fibre or a gap
  const cellA = floor(twist.mul(9));
  const cellB = floor(uv().y.mul(26)).add(floor(uv().x.mul(length * 22)).mul(31.7));
  const pick = hash(cellA.mul(12.9898).add(cellB.mul(78.233)).add(seed));
  const along01 = fract(twist.mul(9));
  const taper = smoothstep(0, 0.35, along01).mul(smoothstep(1, 0.65, along01));
  mat.opacityNode = step(float(1 - density), pick).mul(taper);
  mat.alphaTest = 0.4;
  mat.colorNode = vec3(0.42, 0.07, 0.05).mul(pick.mul(0.4).add(0.7));
  return mat;
}

/** A length of yarn along `curve`: core plus two fuzz layers, revealed together. */
export function makeYarn(bin: Bin, curve: CatmullRomCurve3, radius = THREAD_R, seed = 1) {
  const length = curve.getLength();
  const tubular = Math.max(48, Math.round(length * 14));
  const radial = 8;
  const group = new Group();
  const core = bin.add(new TubeGeometry(curve, tubular, radius, radial, false));
  const mat = makeThreadMaterial(bin, length);
  const coreMesh = new Mesh(core, mat);
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  group.add(coreMesh);
  const geos = [core];
  [
    { r: 1.35, d: 0.55 },
    { r: 1.8, d: 0.22 },
  ].forEach((layer, k) => {
    const g = bin.add(new TubeGeometry(curve, tubular, radius * layer.r, radial, false));
    const m = new Mesh(g, makeFuzzMaterial(bin, length, layer.d, seed * 7 + k));
    group.add(m);
    geos.push(g);
  });
  return {
    group,
    mat,
    /** Show the first `frac` of the yarn (it unrolls along its length). */
    reveal(frac: number) {
      const f = Math.max(0, Math.min(1, frac));
      for (const g of geos) g.setDrawRange(0, Math.round(f * tubular) * radial * 6);
    },
  };
}

/**
 * Path of a string pinned at `a` and `b` (pin heads, which sit above the desk).
 * It drops from each pin to the surface over a short distance, lies on the desk
 * pulled almost straight between them (with a little hand-laid drift), and
 * never sinks below `floor`. With `sag` > 0 it instead hangs in a shallow
 * catenary between the pins, resting on the floor where it would touch it.
 */
export function threadCurve(
  a: Vector3,
  b: Vector3,
  floor = THREAD_R,
  sag = 0,
  seed = 1,
  floorAt?: (x: number, y: number) => number,
) {
  let s = seed * 9301 + 49297;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const len = a.distanceTo(b);
  const n = Math.max(8, Math.round(len * 3));
  const side = new Vector3(-(b.y - a.y), b.x - a.x, 0).normalize();
  // two slow random drifts sideways, zero at the pins (the string is pulled taut there)
  const f1 = (rnd() - 0.5) * Math.min(0.35, len * 0.02);
  const f2 = (rnd() - 0.5) * Math.min(0.2, len * 0.012);
  const pts: Vector3[] = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const p = a.clone().lerp(b, t);
    p.addScaledVector(side, Math.sin(Math.PI * t) * f1 + Math.sin(2 * Math.PI * t) * f2);
    let z: number;
    if (sag > 0) {
      z = a.z + (b.z - a.z) * t - sag * 4 * t * (1 - t);
    } else {
      // fall from the pin heads to the desk within ~0.35 units at each end
      const d0 = t * len;
      const d1 = (1 - t) * len;
      z = floor + (a.z - floor) * Math.exp(-d0 / 0.12) + (b.z - floor) * Math.exp(-d1 / 0.12);
    }
    const under = floorAt ? floorAt(p.x, p.y) : 0;
    p.z = Math.max(floor + under, z);
    pts.push(p);
  }
  return new CatmullRomCurve3(pts, false, "centripetal");
}

/** A turn of string wrapped round a pin's needle, where a string is tied off. */
export function makeThreadWrap(bin: Bin, mat: MeshStandardNodeMaterial) {
  const geo = bin.add(new TorusGeometry(0.045, THREAD_R * 1.1, 8, 18));
  const m = new Mesh(geo, mat);
  m.castShadow = true;
  return m;
}
