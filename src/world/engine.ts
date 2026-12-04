import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardNodeMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Fog,
  Raycaster,
  RenderPipeline,
  Scene,
  SpotLight,
  TextureLoader,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGPURenderer,
} from "three/webgpu";
import { float, length, mix, pass, positionWorld, rand, screenUV, smoothstep, time, uniform, vec3 } from "three/tsl";
import { loadFont, loadFontTexture } from "lettra/three";
import { deskTexture } from "./textures";
import { createHero } from "./scenes/hero";
import { createProfile } from "./scenes/profile";
import { createBoard } from "./scenes/board";
import { createCases } from "./scenes/cases";
import { createIdCard } from "./scenes/idcard";
import { createFinale } from "./scenes/finale";
import { createTypewriter } from "./scenes/typewriter";
import { approach } from "./util";
import { stationByName } from "./layout";
import { CameraRig } from "./rig";
import { createStrings } from "./strings";
import type { FrameContext, Shared, StageFrame, WorldScene } from "./types";

export type WorldContent = {
  caseNo: string;
  name: string;
  role: string;
  profile: string;
  skills: { name: string; area: string; level: string }[];
  projects: { name: string; summary: string; stack: string; closed: boolean }[];
  education: { school: string; program: string; year: string };
  contact: { email: string; github: string; linkedin: string };
  prompt: string;
};

export type WorldHandle = { dispose(): void };

const TORCH_RADIUS = 1.7; // world units on the z = 0 plane

/**
 * One renderer, one camera, one desk. Every scene follows a DOM element marked
 * data-stage="…", so the 3D scrolls with the HTML around it, as if the camera
 * were panning down a long desk covered in evidence.
 */
export async function createWorld(
  host: HTMLElement,
  content: WorldContent,
  onProgress: (step: string, value: number) => void,
  isCancelled: () => boolean,
): Promise<WorldHandle | null> {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = window.matchMedia("(max-width: 760px), (pointer: coarse)").matches;

  onProgress("starting renderer", 0.08);
  const renderer = new WebGPURenderer({
    antialias: true,
    // ?webgl in the URL forces the WebGL2 backend (handy for testing the fallback)
    forceWebGL: new URLSearchParams(window.location.search).has("webgl"),
  });
  await renderer.init();
  if (isCancelled()) {
    renderer.dispose();
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  host.appendChild(canvas);

  const scene = new Scene();
  scene.background = new Color("#0f0e0c");
  const fog = new Fog(0x0f0e0c, 20, 60);
  scene.fog = fog;
  const camera = new PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 60);
  camera.position.set(0, 0, 10);
  scene.add(camera);

  // ---------- lights: a dim room, a warm desk lamp, and the visitor's flashlight ----------
  const hemi = new HemisphereLight(0xf3ede2, 0x2a2620, 0.75);
  scene.add(hemi);
  const lamp = new DirectionalLight(0xffe6c4, 1.35);
  lamp.position.set(-5, 6, 9);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  lamp.shadow.bias = -0.0004;
  lamp.shadow.radius = 4;
  scene.add(lamp, lamp.target);

  const spot = new SpotLight(0xfff0d8, 4.2, 0, 0.19, 0.85, 0);
  spot.position.set(0, 0, 9);
  spot.castShadow = !mobile;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.bias = -0.0005;
  scene.add(spot, spot.target);

  const torchPoint = uniform(new Vector3());
  const torchStrength = uniform(1);
  const torchRadius = uniform(TORCH_RADIUS);
  const beam = smoothstep(torchRadius, torchRadius.mul(0.3), length(positionWorld.xy.sub(torchPoint.xy)));
  const textLight = mix(float(0.62), float(1.15), beam.mul(torchStrength));

  // ---------- the desk: one long surface everything lies on ----------
  const DESK_W = 90;
  const DESK_H = 170;
  const deskTex = deskTexture();
  deskTex.repeat.set(DESK_W / 6, DESK_H / 6);
  const deskMat = new MeshStandardNodeMaterial({ map: deskTex, roughness: 0.78, metalness: 0 });
  const deskGeo = new PlaneGeometry(DESK_W, DESK_H);
  const desk = new Mesh(deskGeo, deskMat);
  desk.receiveShadow = true;
  desk.position.set(0, -48, -0.06);
  scene.add(desk);

  onProgress("loading typefaces", 0.22);
  const [regFont, regMap, boldFont, boldMap, photo] = await Promise.all([
    loadFont("/fonts/courier-400.json"),
    loadFontTexture("/fonts/courier-400.png"),
    loadFont("/fonts/courier-700.json"),
    loadFontTexture("/fonts/courier-700.png"),
    new TextureLoader().loadAsync("/evidence/photo.jpg"),
  ]);
  photo.colorSpace = SRGBColorSpace;
  if (isCancelled()) {
    [regMap, boldMap, photo].forEach((t) => t.dispose());
    renderer.dispose();
    canvas.remove();
    return null;
  }

  onProgress("laying out evidence", 0.36);
  const shared: Shared = {
    renderer,
    scene,
    camera,
    regular: { font: regFont, map: regMap },
    bold: { font: boldFont, map: boldMap },
    photo,
    torch: { point: torchPoint.value, textLight },
    reduceMotion,
    mobile,
  };
  const scenes: WorldScene[] = [
    createHero(shared, content),
    createProfile(shared, content),
    createBoard(shared, content),
    createCases(shared, content),
    createIdCard(shared, content),
    createFinale(shared, content),
    createTypewriter(shared, content),
  ];

  // ---------- post: film grain and a vignette, like a photo of the desk ----------
  const pipeline = new RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  const color = scenePass.getTextureNode();
  const vignette = smoothstep(float(0.95), float(0.3), length(screenUV.sub(0.5)).mul(1.25));
  const grain = rand(screenUV.add(time.mul(0.37).fract())).sub(0.5).mul(reduceMotion ? 0.015 : 0.028);
  pipeline.outputNode = color.mul(mix(float(0.5), float(1), vignette)).add(vec3(grain));

  // ?snap makes the camera jump straight to the scroll position (no easing), for screenshots
  const rig = new CameraRig(camera, reduceMotion, new URLSearchParams(window.location.search).has("snap"));
  const strings = createStrings(scene);
  const resize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    rig.measure();
  };
  resize();
  window.addEventListener("resize", resize);
  // layout can shift after fonts load; re-measure the stops once things settle
  const remeasure = window.setTimeout(() => rig.measure(), 600);

  // three.js compiles one batch of pipelines at a time: warm scenes in order
  for (let i = 0; i < scenes.length; i++) {
    onProgress(`examining exhibit ${i + 1} of ${scenes.length}`, 0.4 + (i / scenes.length) * 0.6);
    await scenes[i].warmup();
    if (isCancelled()) break;
  }

  const teardown = () => {
    scenes.forEach((s) => s.dispose());
    [regMap, boldMap, photo, deskTex].forEach((t) => t.dispose());
    deskGeo.dispose();
    strings.dispose();
    window.clearTimeout(remeasure);
    deskMat.dispose();
    pipeline.dispose();
    renderer.dispose();
    canvas.remove();
    window.removeEventListener("resize", resize);
  };
  if (isCancelled()) {
    teardown();
    return null;
  }

  // ---------- pointer ----------
  const ndc = new Vector2();
  let hasPointer = false;
  let pressed = false;
  const setNdc = (e: PointerEvent) => {
    ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    hasPointer = true;
  };
  const onMove = (e: PointerEvent) => setNdc(e);
  const onDown = (e: PointerEvent) => {
    setNdc(e);
    pressed = true;
  };
  const onUp = (e: PointerEvent) => {
    pressed = false;
    if (e.pointerType !== "mouse") hasPointer = false;
  };
  const onLeave = () => {
    hasPointer = false;
    pressed = false;
  };
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerdown", onDown, { passive: true });
  window.addEventListener("pointerup", onUp, { passive: true });
  window.addEventListener("pointercancel", onUp, { passive: true });
  document.documentElement.addEventListener("pointerleave", onLeave);

  // ---------- frame loop ----------
  const raycaster = new Raycaster();
  const stageEls = new Map<string, HTMLElement | null>();
  const frames = new Map<string, StageFrame>(
    scenes.map((s) => [s.stage, { center: new Vector3(), width: 0, height: 0, progress: 0, visible: false }]),
  );
  const ctx: FrameContext = {
    time: 0,
    dt: 0,
    stage: frames.values().next().value!,
    pointer: null,
    rayOrigin: new Vector3(),
    rayDir: new Vector3(),
    pressed: false,
  };

  const measure = (name: string, f: StageFrame) => {
    let el = stageEls.get(name);
    if (!el || !el.isConnected) {
      el = document.querySelector<HTMLElement>(`[data-stage="${name}"]`);
      stageEls.set(name, el);
    }
    if (!el) {
      f.visible = false;
      return;
    }
    const vh = window.innerHeight;
    const r = el.getBoundingClientRect();
    // a pinned (sticky) stage takes its scroll progress from the element it is pinned inside
    const trackSel = el.dataset.track;
    const track = trackSel ? document.querySelector<HTMLElement>(trackSel) : null;
    const tr = track ? track.getBoundingClientRect() : r;
    // the scene lies at its fixed place on the desk; the camera comes to it
    const st = stationByName(name)!;
    f.width = st.virtual?.[0] ?? st.frame[0];
    f.height = st.virtual?.[1] ?? st.frame[1];
    f.center.copy(st.anchor);
    f.progress = track ? -tr.top / Math.max(1, tr.height - vh) : (vh - r.top) / (vh + r.height);
    f.visible = true;
  };

  const aim = new Vector3();
  const spotOffset = new Vector3();
  const lampOffset = new Vector3(-5, 6, 9);
  const hit = new Vector3();
  let last = performance.now();
  const frame = () => {
    const nowMs = performance.now();
    ctx.dt = Math.min((nowMs - last) / 1000, 0.05);
    ctx.time = nowMs / 1000;
    last = nowMs;
    ctx.pressed = pressed;

    rig.update(ctx.dt, ctx.time, hasPointer ? ndc.x : 0, hasPointer ? ndc.y : 0);
    camera.updateMatrixWorld();
    const dist = rig.distance;
    fog.near = dist * 0.9 + 4;
    fog.far = dist * 2.4 + 24;
    torchRadius.value = TORCH_RADIUS * (dist / 10);
    lamp.target.position.copy(rig.target);
    lamp.position.copy(rig.target).add(lampOffset);
    const half = dist * 0.75;
    const sc = lamp.shadow.camera;
    if (Math.abs(sc.right - half) > 0.5) {
      sc.left = -half;
      sc.right = half;
      sc.top = half;
      sc.bottom = -half;
      sc.near = 0.5;
      sc.far = 60;
      sc.updateProjectionMatrix();
    }

    if (hasPointer) {
      raycaster.setFromCamera(ndc, camera);
      ctx.pointer = ndc;
      ctx.rayOrigin.copy(raycaster.ray.origin);
      ctx.rayDir.copy(raycaster.ray.direction);
      const t = -ctx.rayOrigin.z / ctx.rayDir.z;
      hit.copy(ctx.rayDir).multiplyScalar(t).add(ctx.rayOrigin);
    } else {
      ctx.pointer = null;
      // no pointer (touch, idle): the beam drifts slowly around what the camera looks at
      const t = reduceMotion ? 0 : ctx.time;
      hit.set(rig.target.x + Math.sin(t * 0.37) * dist * 0.2, rig.target.y + Math.cos(t * 0.23) * dist * 0.14, 0);
    }
    aim.x = approach(aim.x, hit.x, 9, ctx.dt);
    aim.y = approach(aim.y, hit.y, 9, ctx.dt);
    torchPoint.value.copy(aim);
    spot.target.position.copy(aim);
    // the flashlight is held just below the camera
    spot.position.copy(camera.position).add(spotOffset.set(0.3, -0.6, -0.5).applyQuaternion(camera.quaternion));

    strings.update(rig.u, frames.get("finale")?.progress ?? 0, reduceMotion);

    for (const s of scenes) {
      const f = frames.get(s.stage)!;
      measure(s.stage, f);
      s.setVisible(f.visible);
      if (!f.visible) continue;
      ctx.stage = f;
      s.update(ctx);
    }
    pipeline.render();
  };
  renderer.setAnimationLoop(frame);
  torchStrength.value = 1;
  onProgress("case file open", 1);

  return {
    dispose() {
      renderer.setAnimationLoop(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      teardown();
    },
  };
}
