import { Group, Vector3, type Mesh, type Scene } from "three/webgpu";
import { CONVERGING, STATIONS, SURFACES, stationByName } from "./layout";
import { Bin, THREAD_R, makePin, makeThreadWrap, makeYarn, threadCurve } from "./props";

/**
 * The thread through the whole investigation: one length of red string per
 * hop between exhibits, laid out as the camera travels along it, plus the
 * strings that converge on the photo once the subject is identified.
 */
export function createStrings(scene: Scene) {
  const bin = new Bin();
  const group = new Group();
  scene.add(group);

  const pinAt = (name: string) => {
    const s = stationByName(name)!;
    return s.anchor.clone().add(s.pin);
  };

  /** Height of whatever lies on the desk at (x, y): the string rests on paper rather than under it. */
  const floorAt = (x: number, y: number) => {
    let h = 0;
    for (const r of SURFACES) if (Math.abs(x - r.x) < r.w / 2 && Math.abs(y - r.y) < r.h / 2) h = Math.max(h, r.z);
    return h;
  };
  const R = THREAD_R * 1.15; // a touch heavier than the board string, so it reads from the camera's height

  /** A string between two points with its own material (the twist pitch depends on its length). */
  const lay = (a: Vector3, b: Vector3, sag: number, seed: number) => {
    const curve = threadCurve(a, b, R, sag, seed, floorAt);
    const yarn = makeYarn(bin, curve, R, seed);
    yarn.reveal(0);
    group.add(yarn.group);
    // tie it off round the pin it starts from
    const wrap = makeThreadWrap(bin, yarn.mat);
    wrap.position.copy(a).setZ(Math.max(R, a.z - 0.05));
    group.add(wrap);
    return { yarn, wrap };
  };

  const hops = STATIONS.slice(0, -1).map((s, i) => lay(pinAt(s.name), pinAt(STATIONS[i + 1].name), 0, i + 1));
  for (const s of STATIONS) {
    const pin = makePin(bin);
    const p = pinAt(s.name);
    pin.position.set(p.x, p.y, Math.max(0, p.z - 0.16));
    group.add(pin);
  }

  // strings converging on the finale photo: pulled across from each exhibit, sagging onto the desk
  const finale = stationByName("finale")!;
  // the strings meet at the top edge of the polaroid, not across the face
  const photo = finale.anchor.clone().add(new Vector3(0, 2.45, 0.3));
  const converging = CONVERGING.map((name, i) => lay(pinAt(name), photo, 0.9, 20 + i));

  const reveal = (h: { yarn: ReturnType<typeof makeYarn>; wrap: Mesh }, frac: number) => {
    h.yarn.reveal(frac);
    h.wrap.visible = frac > 0;
  };

  return {
    /**
     * `u`: the camera's station index (string to the next exhibit unrolls ahead of the camera).
     * `finale`: scroll progress through the finale (converging strings run while the photo assembles).
     */
    update(u: number, finale: number, reduceMotion: boolean) {
      hops.forEach((h, i) => reveal(h, reduceMotion ? (u > i ? 1 : 0) : (u - i) * 1.25 + 0.08));
      converging.forEach((h, i) => reveal(h, reduceMotion ? (finale > 0.1 ? 1 : 0) : (finale - 0.05 - i * 0.05) / 0.4));
    },
    dispose() {
      group.removeFromParent();
      bin.dispose();
    },
  };
}
