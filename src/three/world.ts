import * as THREE from "three";
import { buildCharacter } from "./character";
import { clamp01, facetGeometry, smoothstep } from "./parts";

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
varying float vH;
varying vec3 vPos;
varying float vDist;
void main() {
  vH = position.y;
  vPos = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const terrainFragment = /* glsl */ `
precision highp float;
uniform float uDensity;
uniform float uNear;
uniform float uFar;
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
  gl_FragColor = vec4(mix(bg, vec3(0.93), line * fog * major), 1.0);
}`;

/** The world behind the screen: contour-line terrain, the trail, the skills wall. */
export function buildWorld(o: { roles: number; mobile: boolean }) {
  const group = new THREE.Group();
  group.visible = false;
  const v = new THREE.Vector3();

  const seg = o.mobile ? 150 : 260;
  const geo = new THREE.PlaneGeometry(180, 180, seg, seg);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -32);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  const terrain = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms: { uDensity: { value: 2.6 }, uNear: { value: 30 }, uFar: { value: 125 } },
      vertexShader: terrainVertex,
      fragmentShader: terrainFragment,
    }),
  );
  group.add(terrain);

  // dotted trail
  const pts: number[] = [];
  for (let i = 0; i <= 150; i++) {
    trailPoint(i / 150, v);
    pts.push(v.x, v.y + 0.14, v.z);
  }
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  group.add(
    new THREE.Points(
      trailGeo,
      new THREE.PointsMaterial({ color: 0xb9a5ff, size: 0.2, sizeAttenuation: true, toneMapped: false }),
    ),
  );

  // one waypoint pin per role, just left of the trail (the camera walks on the right)
  const whiteB = new THREE.MeshBasicMaterial({ color: 0xededed, toneMapped: false, side: THREE.DoubleSide });
  const accentB = new THREE.MeshBasicMaterial({ color: 0xa78bfa, toneMapped: false });
  const gems: THREE.Mesh[] = [];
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
    group.add(pin);
  }

  const walker = buildCharacter();
  group.add(walker.root);
  const walked = { s: WALKER_LEAD, time: 0, moving: 0 };

  // skills wall: the room's diamond panels, at landmark scale
  const cols = 16;
  const rows = 8;
  const end = trailPoint(1, new THREE.Vector3());
  const wallCenter = new THREE.Vector3(end.x, end.y + 5.4, end.z - 9);
  const wall = new THREE.InstancedMesh(
    facetGeometry(1, 0.3, 0.2, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xe6e6ea, roughness: 0.65, metalness: 0.05, flatShading: true }),
    cols * rows,
  );
  wall.position.copy(wallCenter);
  wall.frustumCulled = false;
  group.add(wall);
  const cells: { x: number; y: number; rot: number; dist: number }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c - (cols - 1) / 2;
      const y = r - (rows - 1) / 2;
      cells.push({ x, y, rot: (((c * 7 + r * 13) % 4) * Math.PI) / 2, dist: Math.hypot(x, y) });
    }
  }

  const ambient = new THREE.AmbientLight(0xffffff, 0.35);
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.position.copy(wallCenter).add(new THREE.Vector3(-9, 5, 10));
  sun.target.position.copy(wallCenter);
  const glow = new THREE.PointLight(0xa78bfa, 260, 40, 2);
  glow.position.copy(wallCenter).add(new THREE.Vector3(5, -5, 5));
  group.add(ambient, sun, sun.target, glow);

  const dummy = new THREE.Object3D();
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -wallCenter.z);
  const hit = new THREE.Vector3();

  function layoutWall(reveal: number, hx: number, hy: number, time: number) {
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      const d = Math.hypot(c.x - hx, c.y - hy);
      const push =
        -0.55 * Math.exp((-d * d) / 2.4) + 0.07 * Math.sin(d * 1.9 - time * 2.6) * Math.exp(-d * 0.3);
      const r = clamp01(reveal - c.dist * 0.16);
      const e = 1 - Math.pow(1 - r, 3);
      dummy.position.set(c.x, c.y, push - (1 - e) * 1.5);
      dummy.rotation.set(0, (1 - e) * Math.PI, c.rot);
      dummy.scale.setScalar(Math.max(0.001, e));
      dummy.updateMatrix();
      wall.setMatrixAt(i, dummy.matrix);
    }
    wall.instanceMatrix.needsUpdate = true;
  }
  layoutWall(0, 999, 999, 0);

  return {
    group,
    wallCenter,
    update(time: number, u: number, pointer: THREE.Vector2, camera: THREE.Camera, still: boolean) {
      for (const g of gems) g.rotation.y = time * 0.8;

      // the walker keeps pace with the camera along the trail
      const s = 0.86 * clamp01(u - 5) + WALKER_LEAD;
      trailFrame(s, 0, 0, walker.root.position);
      walker.root.rotation.y = Math.atan2(tangent.x, tangent.z);
      const dt = time - walked.time;
      const target = Math.abs(s - walked.s) > 1e-5 ? 1 : 0;
      walked.moving += (target - walked.moving) * (1 - Math.exp(-dt * 7));
      walked.time = time;
      walked.s = s;
      walker.pose(s * TRAIL_LENGTH, walked.moving, time);

      if (u < 5.7 || u >= 7.08) return;
      ray.setFromCamera(pointer, camera);
      const ok = !still && ray.ray.intersectPlane(plane, hit);
      layoutWall(
        still ? 99 : (u - 6.0) * 3.4,
        ok ? hit.x - wallCenter.x : 999,
        ok ? hit.y - wallCenter.y : 999,
        time,
      );
    },
  };
}
