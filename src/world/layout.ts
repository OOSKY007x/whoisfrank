import { Vector3 } from "three/webgpu";

/**
 * Where each piece of evidence lies on the one long desk (world units, z = 0
 * is the desk surface). The story runs "down" the desk (−y) and zigzags left
 * and right so the camera has somewhere to swing.
 *
 * `frame` is the area the camera fits in view when it stops at the exhibit.
 * `virtual` is the stage size handed to the scene so its own fit-to-stage
 * maths comes out at scale 1 (the scenes were built against a DOM stage).
 * `pin` is where the red string is pinned, relative to the anchor.
 */
export type Station = {
  name: string;
  anchor: Vector3;
  frame: [number, number];
  virtual?: [number, number];
  pin: Vector3;
  /** Where the camera aims, relative to the anchor, if not the anchor itself. */
  aim?: Vector3;
};

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

export const STATIONS: Station[] = [
  { name: "hero", anchor: v(0, 0), frame: [14, 9.2], virtual: [13.5, 8.2], pin: v(5.2, -3.6, 0.1) },
  { name: "profile", anchor: v(7.5, -13), frame: [9, 9], virtual: [7.4, 7.6], pin: v(-2.4, 3.2, 0.1) },
  { name: "board", anchor: v(-5.5, -27), frame: [15.5, 9.4], virtual: [14.4, 8.4], pin: v(7.3, -1.5, 0.1) },
  { name: "cases", anchor: v(6.5, -41), frame: [12, 9], virtual: [10.4, 7.9], pin: v(-3.8, 2.6, 0.4) },
  { name: "idcard", anchor: v(-4.5, -54), frame: [9.5, 8.6], virtual: [7.4, 7.2], pin: v(2.6, 2.2, 0.9) },
  { name: "finale", anchor: v(1.5, -68), frame: [14.5, 10.4], virtual: [14, 9.6], pin: v(-5.2, -1, 0.1) },
  { name: "typewriter", anchor: v(-3, -92), frame: [12, 17], virtual: [11.4, 12.2], pin: v(-4.6, 2.4, 1.1), aim: v(0, -2.6) },
];

/** Flat things the string may cross: it lies on top of them instead of passing through. */
export const SURFACES: { x: number; y: number; w: number; h: number; z: number }[] = [
  { x: 0.35, y: -0.08, w: 7.6, h: 5.3, z: 0.035 }, // hero folder + sheet
  { x: 7.5, y: -13, w: 5.2, h: 6.6, z: 0.03 }, // profile sheet
  { x: 1.5, y: -68, w: 9.4, h: 7.0, z: 0.03 }, // finale sheet
];

export const stationByName = (name: string) => STATIONS.find((s) => s.name === name);

/** The wide shot after the photo comes together: the whole desk, every string running to the photo. */
export const OVERVIEW = {
  // low behind the photo, looking back up the desk: every string runs toward the camera
  target: v(1.2, -55, 0),
  eye: v(2.4, -83.5, 11),
};

/** Exhibits whose strings converge on the photo in the finale (everything examined before it). */
export const CONVERGING = ["profile", "board", "cases", "idcard"];
