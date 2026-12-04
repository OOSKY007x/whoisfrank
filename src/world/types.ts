import type { Camera, Scene, Texture, Vector2, Vector3, WebGPURenderer } from "three/webgpu";
import type { MSDFFont } from "lettra";
import type { Node } from "three/webgpu";

// ---------- palette ----------
export const DESK = "#1c1b18";
export const PAPER = "#ece6d8";
export const INK = "#26221c";
export const INK_FADED = "#6f675a";
export const STAMP = "#c43a28";
export const MANILA = "#c9a86a";
export const CORK = "#8a6a45";
export const STRING = "#b3261e";

/** Monospace advance of the baked Courier Prime atlases, in baked px (both weights). */
export const ADVANCE_PX = 38;

export type FontPair = { font: MSDFFont; map: Texture };

export type Torch = {
  /** World-space point the flashlight is aimed at (z = 0 plane). */
  point: Vector3;
  /** 0..1 multiplier for unlit materials (text, stamps) by distance from the beam. */
  textLight: Node;
};

export type Shared = {
  renderer: WebGPURenderer;
  scene: Scene;
  camera: Camera;
  regular: FontPair;
  bold: FontPair;
  photo: Texture;
  torch: Torch;
  reduceMotion: boolean;
  mobile: boolean;
};

/** Where a scene's DOM stage sits this frame, converted to world units at z = 0. */
export type StageFrame = {
  center: Vector3;
  width: number;
  height: number;
  /** 0 when the stage's top meets the viewport bottom, 0.5 centred, 1 when its bottom meets the top. */
  progress: number;
  visible: boolean;
};

export type FrameContext = {
  time: number;
  dt: number;
  stage: StageFrame;
  pointer: Vector2 | null;
  rayOrigin: Vector3;
  rayDir: Vector3;
  pressed: boolean;
};

export interface WorldScene {
  stage: string;
  warmup(): Promise<void>;
  update(ctx: FrameContext): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}
