import * as THREE from "three";
import { clamp01, smoothstep, smoother } from "./parts";
import { createTopo } from "./topo";
import { createScreen } from "./screen";
import { buildRoom, SCREEN_CENTER, SCREEN_H, SCREEN_W } from "./room";
import { buildWorld, trailFrame, WALKER_LEAD } from "./world";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export type EngineOptions = {
  canvas: HTMLCanvasElement;
  reducedMotion: boolean;
  mobile: boolean;
  roles: number;
  skills: { category: string; items: string[] }[];
  name: string;
  tagline: string;
  email: string;
};

export type Engine = {
  /** u = section index + progress through that section (see Portfolio.tsx) */
  setProgress(u: number): void;
  /** pointer in 0..1 viewport coordinates, origin top-left */
  setPointer(x: number, y: number): void;
  resize(): void;
  dispose(): void;
};

const FOV = 32;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const KEY_U = [0, 1, 1.8, 2.7, 3];
/** the scene swaps room -> world behind the opaque desktop, and back behind a black fade */
const WORLD_IN = 3.5;
const WORLD_OUT = 7.08;
const TOP_P = new THREE.Vector3(0, 64, -24);
const TOP_T = new THREE.Vector3(0, 0, -30);

export function createEngine(o: EngineOptions): Engine {
  const renderer = new THREE.WebGLRenderer({
    canvas: o.canvas,
    antialias: !o.mobile,
    powerPreference: "high-performance",
  });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, o.mobile ? 1.5 : 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.autoClear = false;
  renderer.setClearColor(0x0a0a0a, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !o.mobile;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 400);
  const topo = createTopo();
  const screen = createScreen({ name: o.name, tagline: o.tagline, email: o.email });
  const room = buildRoom(screen.texture, !o.mobile);
  const world = buildWorld({ roles: o.roles, mobile: o.mobile, skills: o.skills });
  scene.add(room.group, world.group);
  // soft studio reflections, so bevels and glossy surfaces catch light
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  void document.fonts?.ready.then(() => screen.invalidate());

  // ---- camera path -------------------------------------------------------
  let aspect = 1;
  const S = SCREEN_CENTER;
  const iso = { p: new THREE.Vector3(), t: new THREE.Vector3() };
  const wallPose = { p: new THREE.Vector3(), t: new THREE.Vector3() };
  let curveP = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(1, 1, 1)]);
  let targets: THREE.Vector3[] = [];
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const f = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();

  /** slide the framing so the subject sits right (sx) or up (sy) of centre */
  function shift(p: THREE.Vector3, t: THREE.Vector3, sx: number, sy: number) {
    f.subVectors(t, p).normalize();
    right.crossVectors(f, THREE.Object3D.DEFAULT_UP).normalize();
    up.crossVectors(right, f);
    p.addScaledVector(right, -sx).addScaledVector(up, -sy);
    t.addScaledVector(right, -sx).addScaledVector(up, -sy);
  }

  function rebuildPath() {
    const wide = aspect >= 1;
    // Back off until the room's width fits. Squarer windows put the camera closer, where
    // perspective widens the near corner, so they get extra margin and less sideways shift.
    const d = 11.2 * Math.max(1, (1.08 + 0.35 * smoothstep(0.5, 1, aspect)) / aspect);
    iso.t.set(0.1, 1.05, -0.3);
    iso.p.copy(iso.t).addScaledVector(new THREE.Vector3(1, 0.78, 1).normalize(), d);
    const vh = 2 * d * TAN;
    shift(iso.p, iso.t, vh * aspect * 0.17 * smoothstep(1.2, 1.7, aspect), wide ? 0 : vh * 0.1);

    const d60 = Math.max(SCREEN_H / 2 / TAN / 0.6, SCREEN_W / 2 / (TAN * aspect) / 0.9);
    const dCover = Math.min(SCREEN_H / 2 / TAN, SCREEN_W / 2 / (TAN * aspect)) * 0.9;
    curveP = new THREE.CatmullRomCurve3(
      [
        iso.p.clone(),
        new THREE.Vector3(2.9, 2.2, 3.9),
        new THREE.Vector3(S.x, 1.38, wide ? 1.25 : 2.4),
        new THREE.Vector3(S.x, S.y + 0.01, S.z + d60),
        new THREE.Vector3(S.x, S.y, S.z + dCover),
      ],
      false,
      "centripetal",
    );
    targets = [iso.t.clone(), new THREE.Vector3(0.3, 1.05, -1.2), S, S, S];

    // third person: low behind the walker, looking down the lane at the wall. Narrow screens
    // back off so more of the wall fits across.
    const back = wide ? 9.5 : 14;
    wallPose.p.copy(world.origin).add(new THREE.Vector3(0, wide ? 2.3 : 3, back));
    wallPose.t.copy(world.origin).add(new THREE.Vector3(0, wide ? 2.6 : 2.4, -12));
  }

  // Walk alongside the walker: the camera tracks him from his right, so he crosses the screen
  // left to right in profile with the waypoints passing behind him. On wide screens it aims
  // a step behind him, which puts him right of centre and clear of the text column; narrow
  // screens aim straight at him.
  const trailCam = (s: number, out: THREE.Vector3) => trailFrame(s, 5, 1.3, out);
  const trailLook = (s: number, out: THREE.Vector3) =>
    trailFrame(s + (aspect >= 1 ? -0.007 : WALKER_LEAD), 0, 0.75, out);

  /** writes the camera position into P and its look-at point into T */
  function pose(u: number) {
    if (u < WORLD_IN) {
      const uu = Math.min(u, 3);
      let i = 0;
      while (i < KEY_U.length - 2 && uu >= KEY_U[i + 1]) i++;
      const w = (uu - KEY_U[i]) / (KEY_U[i + 1] - KEY_U[i]);
      curveP.getPoint((i + w) / (KEY_U.length - 1), P);
      T.lerpVectors(targets[i], targets[i + 1], smoothstep(0, 1, w));
    } else if (u < 4) {
      P.copy(TOP_P);
      T.copy(TOP_T);
    } else if (u < 5) {
      const w = smoother(u - 4);
      P.lerpVectors(TOP_P, trailCam(0, A), w);
      T.lerpVectors(TOP_T, trailLook(0, B), w);
    } else if (u < 6) {
      const s = (u - 5) * 0.86;
      trailCam(s, P);
      trailLook(s, T);
    } else if (u < WORLD_OUT) {
      const w = smoother((u - 6) / 0.5);
      P.lerpVectors(trailCam(0.86, A), wallPose.p, w);
      T.lerpVectors(trailLook(0.86, B), wallPose.t, w);
    } else {
      const w = smoother((u - WORLD_OUT) / 0.62);
      A.set(S.x, S.y + 0.06, S.z + 1.25);
      P.lerpVectors(A, iso.p, w);
      T.lerpVectors(S, iso.t, w);
    }
  }

  /** reduced motion: one still framing per section instead of a fly-through */
  function still(u: number) {
    if (u < 1) return 0;
    if (u < 2) return 1.8;
    if (u < 3) return 2.7;
    if (u < WORLD_IN) return 3;
    if (u < 4.5) return 3.9;
    if (u < 5) return 5;
    if (u < 6) return 5 + (Math.floor((u - 5) * o.roles) + 0.6) / o.roles;
    if (u < WORLD_OUT) return 6.9;
    return 8;
  }

  // ---- frame loop --------------------------------------------------------
  let u = 0;
  let raf = 0;
  let last = performance.now();
  let time = 0;
  let first = true;
  let wasInWorld = false;
  let slowFrames = 0;
  const ptrTarget = new THREE.Vector2();
  const ptr = new THREE.Vector2();
  const camP = new THREE.Vector3();
  const camT = new THREE.Vector3();

  function resize() {
    const w = o.canvas.clientWidth || window.innerWidth;
    const h = o.canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    topo.uniforms.uRes.value.set(w, h);
    world.showWall(aspect >= 1);
    rebuildPath();
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!o.reducedMotion) time += dt;
    ptr.lerp(ptrTarget, 1 - Math.exp(-dt * 5));

    const inWorld = u >= WORLD_IN && u < WORLD_OUT;
    const snap = first || inWorld !== wasInWorld || o.reducedMotion;
    wasInWorld = inWorld;
    first = false;

    pose(o.reducedMotion ? still(u) : u);
    const k = snap ? 1 : 1 - Math.exp(-dt * 6.5);
    camP.lerp(P, k);
    camT.lerp(T, k);
    camera.position.copy(camP);
    camera.lookAt(camT);

    room.group.visible = !inWorld;
    world.group.visible = inWorld;

    // the room floats and tilts with the pointer while it is the whole picture
    const float = o.reducedMotion ? 0 : u < 2 ? 1 - smoothstep(0.5, 1.4, u) : smoothstep(7.5, 7.9, u);
    room.group.position.y = Math.sin(time * 0.8) * 0.05 * float;
    room.group.rotation.y = ptr.x * 0.09 * float;
    room.group.rotation.x = -ptr.y * 0.035 * float;

    const night = u >= WORLD_OUT;
    let screenOn = night ? 1 : smoothstep(1.55, 1.62, u);
    if (!night && u > 1.55 && u < 1.72 && Math.sin(time * 45) < 0) screenOn *= 0.35;
    room.setState(screenOn, night ? 1 : 0);
    scene.environmentIntensity = inWorld ? 0.35 : night ? 0.1 : 0.4;
    screen.draw(u, night, time);
    world.update(time, u, ptr, camera, o.reducedMotion);

    const tu = topo.uniforms;
    tu.uTime.value = time;
    tu.uShift.value = u * 0.12;
    tu.uMouse.value.set(ptr.x * 0.5 + 0.5, ptr.y * 0.5 + 0.5);
    tu.uOpacity.value = inWorld
      ? 0.05
      : night
        ? 0.05 + 0.13 * smoothstep(WORLD_OUT, 7.6, u)
        : 0.22 - 0.13 * clamp01(u / 2);

    renderer.clear();
    renderer.render(topo.scene, topo.camera);
    renderer.clearDepth();
    renderer.render(scene, camera);

    // drop to 1x pixels once if this device cannot hold the frame rate
    if (pixelRatio > 1) {
      slowFrames = dt > 0.03 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames > 120) {
        pixelRatio = 1;
        renderer.setPixelRatio(1);
        resize();
      }
    }
  }

  resize();
  raf = requestAnimationFrame(frame);

  return {
    setProgress(value) {
      u = value;
    },
    setPointer(x, y) {
      ptrTarget.set(x * 2 - 1, 1 - y * 2);
    },
    resize,
    dispose() {
      cancelAnimationFrame(raf);
      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      screen.texture.dispose();
      renderer.dispose();
    },
  };
}
