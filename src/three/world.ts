import * as THREE from "three";
import { buildCharacter } from "./character";
import { clamp01, smoother, smoothstep } from "./parts";
import { buildTechWall } from "./techwall";
import { buildWaves } from "./waves";

const Z0 = 6;
const Z1 = -64;
const TRAIL_LENGTH = Z0 - Z1;
/** how far ahead of the camera the walker stays, as a fraction of the trail (about half a step) */
export const WALKER_LEAD = 0.008;

export function trailX(z: number) {
  return 7 * Math.sin(z * 0.07) + 2 * Math.sin(z * 0.19);
}

/** Terrain height. The trail runs through a valley, so hills rise around it. */
export function height(x: number, z: number) {
  const base =
    2.2 * Math.sin(x * 0.11 + 0.5) * Math.cos(z * 0.09) +
    1.2 * Math.sin(x * 0.23 + z * 0.17 + 1.7) +
    0.7 * Math.cos(z * 0.31 - x * 0.13);
  const k = smoothstep(2.5, 14, Math.abs(x - trailX(z)));
  return base * (0.3 + 0.7 * k);
}

/** Point on the trail for s in 0..1 (values past 1 keep going straight on). */
export function trailPoint(s: number, out: THREE.Vector3) {
  const z = Z0 + (Z1 - Z0) * s;
  const x = trailX(z);
  return out.set(x, height(x, z), z);
}

const ahead = new THREE.Vector3();
const tangent = new THREE.Vector3();

/** Like trailPoint, but `side` units to the right of the trail and `lift` above the ground there. */
export function trailFrame(s: number, side: number, lift: number, out: THREE.Vector3) {
  trailPoint(s + 0.004, ahead);
  trailPoint(s, out);
  tangent.subVectors(ahead, out);
  const len = Math.hypot(tangent.x, tangent.z) || 1;
  out.x += (-tangent.z / len) * side;
  out.z += (tangent.x / len) * side;
  out.y = height(out.x, out.z) + lift;
  return out;
}

const terrainVertex = /* glsl */ `
uniform float uFlat;
uniform float uFloor;
varying float vH;
varying vec3 vPos;
varying float vDist;
void main() {
  vH = position.y;
  vPos = position;
  // sinks under the wave field when the walk turns towards the skills wall
  vec3 p = vec3(position.x, mix(position.y, uFloor, uFlat), position.z);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const terrainFragment = /* glsl */ `
precision highp float;
uniform float uDensity;
uniform float uNear;
uniform float uFar;
uniform float uFlat;
varying float vH;
varying vec3 vPos;
varying float vDist;
void main() {
  float v = vH * uDensity;
  float fw = max(fwidth(v), 0.0008);
  float d = abs(fract(v - 0.5) - 0.5);
  float line = 1.0 - smoothstep(0.8, 1.8, d / fw);
  line *= 1.0 - smoothstep(0.3, 0.7, fw);
  float id = floor(v + 0.5);
  float m = mod(id, 4.0);
  if (m < 0.5) line *= step(0.5, fract((vPos.x + vPos.z) * 0.55));
  float major = (m > 1.5 && m < 2.5) ? 1.0 : 0.6;
  float fog = 1.0 - smoothstep(uNear, uFar, vDist);
  vec3 bg = vec3(0.039);
  gl_FragColor = vec4(mix(bg, vec3(0.93), line * fog * major * (1.0 - uFlat)), 1.0);
}`;

/** where the experience trail ends and the skills treadmill begins (walker progress) */
const TRAIL_END = 0.86 + WALKER_LEAD;
/** walking pace on the treadmill, in world units per second */
const PACE = 2.1;

/**
 * The world behind the screen: contour-line terrain and the trail (experience), then a
 * black wave field the walker strides through towards the tech-stack wall (skills).
 */
export function buildWorld(o: { roles: number; mobile: boolean; skills: { category: string; items: string[] }[] }) {
  const group = new THREE.Group();
  group.visible = false;
  const v = new THREE.Vector3();

  const origin = trailPoint(TRAIL_END, new THREE.Vector3());

  const seg = o.mobile ? 150 : 260;
  const geo = new THREE.PlaneGeometry(180, 180, seg, seg);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -32);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  const terrainU = {
    uDensity: { value: 2.6 },
    uNear: { value: 30 },
    uFar: { value: 125 },
    uFlat: { value: 0 },
    uFloor: { value: origin.y - 1.5 },
  };
  const terrain = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({ uniforms: terrainU, vertexShader: terrainVertex, fragmentShader: terrainFragment }),
  );
  terrain.frustumCulled = false;
  group.add(terrain);

  const waves = buildWaves(origin, o.mobile);
  group.add(waves.mesh);

  // dotted trail
  const pts: number[] = [];
  for (let i = 0; i <= 150; i++) {
    trailPoint(i / 150, v);
    pts.push(v.x, v.y + 0.14, v.z);
  }
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  const trail = new THREE.Points(
    trailGeo,
    new THREE.PointsMaterial({ color: 0xb9a5ff, size: 0.2, sizeAttenuation: true, toneMapped: false }),
  );
  group.add(trail);

  // one waypoint pin per role, just left of the trail (the camera walks on the right)
  const whiteB = new THREE.MeshBasicMaterial({ color: 0xededed, toneMapped: false, side: THREE.DoubleSide });
  const accentB = new THREE.MeshBasicMaterial({ color: 0xa78bfa, toneMapped: false });
  const gems: THREE.Mesh[] = [];
  const pins = new THREE.Group();
  for (let i = 0; i < o.roles; i++) {
    trailPoint(0.86 * ((i + 0.6) / o.roles), v);
    const x = v.x - 2.6;
    const pin = new THREE.Group();
    pin.position.set(x, height(x, v.z), v.z);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 8), whiteB);
    stem.position.y = 1.1;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), accentB);
    gem.position.y = 2.5;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.6, 48), whiteB);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    pin.add(stem, gem, ring);
    gems.push(gem);
    pins.add(pin);
  }
  group.add(pins);

  const walker = buildCharacter();
  group.add(walker.root);
  const walked = { s: WALKER_LEAD, time: 0, moving: 0, stride: 0, scroll: 0 };

  // skills: the tech-stack wall stands over the far end of the lane, like a sun on the horizon
  const wallCenter = new THREE.Vector3(origin.x, origin.y + 3.7, origin.z - 20);
  const wall = buildTechWall(o.skills, wallCenter);
  group.add(wall.group);
  void document.fonts?.ready.then(() => wall.invalidate());

  const ambient = new THREE.AmbientLight(0xffffff, 0.35);
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.position.copy(wallCenter).add(new THREE.Vector3(-9, 5, 10));
  sun.target.position.copy(wallCenter);
  const glow = new THREE.PointLight(0xa78bfa, 260, 40, 2);
  glow.position.copy(wallCenter).add(new THREE.Vector3(5, -5, 5));
  group.add(ambient, sun, sun.target, glow);

  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -wallCenter.z);
  const hit = new THREE.Vector3();

  return {
    group,
    wallCenter,
    /** the walker's feet while on the skills treadmill */
    origin,
    /** portrait screens are too narrow for the wall, so they list the skills as text instead */
    showWall(on: boolean) {
      wall.group.visible = on;
    },
    update(time: number, u: number, pointer: THREE.Vector2, camera: THREE.Camera, still: boolean) {
      for (const g of gems) g.rotation.y = time * 0.8;
      const dt = time - walked.time;
      walked.time = time;

      // 0 on the trail, 1 on the treadmill: the contour hills sink and the waves rise
      const skill = smoother((u - 6) / 0.45);
      terrainU.uFlat.value = skill;
      trail.visible = pins.visible = skill < 0.25;

      // the walker keeps pace with the camera along the trail, then walks on the spot
      // while the wave field rolls past him
      const s = Math.min(0.86 * clamp01(u - 5) + WALKER_LEAD, TRAIL_END);
      trailFrame(s, 0, 0, walker.root.position);
      const heading = Math.atan2(tangent.x, tangent.z);
      let turn = Math.PI - heading;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      walker.root.rotation.y = heading + turn * skill;

      const step = Math.abs(s - walked.s);
      walked.s = s;
      const treadmill = u >= 6 && u < 7.08 ? skill : 0;
      const target = step > 1e-5 || treadmill > 0.02 ? 1 : 0;
      walked.moving += (target - walked.moving) * (1 - Math.exp(-dt * 7));
      walked.stride += step * TRAIL_LENGTH + dt * PACE * treadmill;
      walked.scroll += dt * PACE * treadmill;
      walker.pose(walked.stride, walked.moving, time, 1 - skill);
      waves.update(walked.scroll, time, skill);

      if (u < 5.7 || u >= 7.08) return;
      ray.setFromCamera(pointer, camera);
      const ok = !still && ray.ray.intersectPlane(plane, hit);
      wall.layout(
        still ? 99 : (u - 6.1) * 5,
        ok ? hit.x - wallCenter.x : 999,
        ok ? hit.y - wallCenter.y : 999,
        time,
      );
    },
  };
}
