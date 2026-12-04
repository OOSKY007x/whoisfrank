import { MathUtils, Vector3, type PerspectiveCamera } from "three/webgpu";
import { OVERVIEW, stationByName, type Station } from "./layout";
import { approach, clamp01, easeInOut, smoothstep } from "./util";

type Pose = { eye: Vector3; target: Vector3; pin?: Vector3; dip: boolean };
type Keyframe = { name: string; a: number; b: number };

/**
 * Drives the camera from page scroll. Each `[data-station]` element is a stop;
 * while the page is scrolled through a stop's dwell range the camera rests
 * over that exhibit. Between stops it travels: it drops low over the red
 * string, banks toward the next exhibit, and rises back up as it arrives.
 */
export class CameraRig {
  /** Continuous station index the camera is at (2.5 = halfway from stop 2 to 3). */
  u = 0;
  readonly eye = new Vector3();
  readonly target = new Vector3();
  roll = 0;
  /** How far the camera is from what it looks at (for fog, torch size, shadows). */
  distance = 10;
  private keys: Keyframe[] = [];
  private poses: Pose[] = [];

  constructor(
    private camera: PerspectiveCamera,
    private reduceMotion: boolean,
    private snap = false,
  ) {}

  /** Re-read the stops from the page (call on resize). */
  measure() {
    const vh = window.innerHeight;
    const els = [...document.querySelectorAll<HTMLElement>("[data-station]")];
    this.keys = els.map((el) => {
      const r = el.getBoundingClientRect();
      const top = r.top + window.scrollY;
      const track = el.dataset.track ? document.querySelector<HTMLElement>(el.dataset.track) : null;
      if (track) {
        const t = track.getBoundingClientRect().top + window.scrollY;
        return { name: el.dataset.station!, a: t, b: t + track.offsetHeight - vh };
      }
      const c = Math.max(0, top + r.height / 2 - vh / 2);
      return { name: el.dataset.station!, a: c, b: c };
    });
    this.poses = this.keys.map((k) => this.poseFor(k.name));
  }

  private poseFor(name: string): Pose {
    if (name === "overview") return { eye: OVERVIEW.eye.clone(), target: OVERVIEW.target.clone(), dip: false };
    const s = stationByName(name) as Station;
    const tanHalf = Math.tan(MathUtils.degToRad(this.camera.fov / 2));
    // on a portrait screen, let the sides of an exhibit crop a little rather than shrinking it
    const fw = s.frame[0] * (this.camera.aspect < 1 ? 0.72 : 1);
    const fh = s.frame[1];
    const d = Math.max(fh / 2 / tanHalf, fw / this.camera.aspect / 2 / tanHalf) * 1.04;
    const target = s.anchor.clone().add(s.aim ?? new Vector3());
    // a slight tilt from the front gives the props depth without distorting the type
    const eye = target.clone().add(new Vector3(0, -d * 0.16, d));
    return { eye, target, pin: s.anchor.clone().add(s.pin), dip: true };
  }

  /** Where the scroll says the camera should be, as a station index. */
  private scrollToU(scroll: number) {
    const k = this.keys;
    if (!k.length || scroll <= k[0].a) return 0;
    for (let i = 0; i < k.length; i++) {
      if (scroll <= k[i].b) return i;
      if (i + 1 < k.length && scroll < k[i + 1].a) {
        const raw = (scroll - k[i].b) / Math.max(1, k[i + 1].a - k[i].b);
        return i + smoothstep(0.1, 0.9, raw);
      }
    }
    return k.length - 1;
  }

  update(dt: number, time: number, lookX: number, lookY: number) {
    if (!this.poses.length) return;
    const goal = this.scrollToU(window.scrollY);
    this.u = this.reduceMotion || this.snap ? goal : approach(this.u, goal, 4.5, dt);
    const i = Math.min(Math.floor(this.u), this.poses.length - 1);
    const t = this.u - i;
    const A = this.poses[i];
    const B = this.poses[Math.min(i + 1, this.poses.length - 1)];

    const e = easeInOut(t);
    const dipping = A.dip && B.dip && A.pin && B.pin;
    if (dipping && t > 0) {
      // low point over the string, a little behind its midpoint, so the camera skims along it
      const mid = A.pin!.clone().lerp(B.pin!, 0.5);
      const dir = B.pin!.clone().sub(A.pin!).normalize();
      const low = mid.sub(dir.clone().multiplyScalar(1.8)).setZ(2.7);
      // quadratic Bézier through `low` at t = 0.5
      const ctrl = low.multiplyScalar(2).sub(A.eye.clone().add(B.eye).multiplyScalar(0.5));
      this.eye
        .copy(A.eye)
        .multiplyScalar((1 - e) * (1 - e))
        .add(ctrl.multiplyScalar(2 * e * (1 - e)))
        .add(B.eye.clone().multiplyScalar(e * e));
      // while skimming, look down the string a little ahead of the camera, then settle on the exhibit
      const ahead = clamp01(e + 0.3 * Math.sin(Math.PI * e));
      const exhibit = A.target.clone().lerp(B.target, ahead);
      const onString = A.pin!.clone().lerp(B.pin!, clamp01(e + 0.38)).setZ(0);
      this.target.copy(exhibit).lerp(onString, Math.sin(Math.PI * e) * 0.85);
      const side = Math.sign(B.target.x - A.target.x) || 1;
      this.roll = Math.sin(Math.PI * e) * 0.2 * side;
    } else {
      this.eye.copy(A.eye).lerp(B.eye, e);
      this.target.copy(A.target).lerp(B.target, e);
      this.roll = 0;
    }

    // a little life while resting: breathing drift and a nudge toward the pointer
    if (!this.reduceMotion) {
      const rest = 1 - Math.sin(Math.PI * t);
      this.eye.x += (Math.sin(time * 0.31) * 0.12 + lookX * 0.35) * rest;
      this.eye.y += (Math.cos(time * 0.23) * 0.1 + lookY * 0.25) * rest;
    }
    this.distance = this.eye.distanceTo(this.target);

    const cam = this.camera;
    cam.position.copy(this.eye);
    cam.up.set(Math.sin(this.roll), Math.cos(this.roll), 0);
    cam.lookAt(this.target);
  }

  /** Index of the stop the camera is closest to, and the stop names in order. */
  get stationName() {
    return this.keys[Math.round(this.u)]?.name ?? "hero";
  }
}
