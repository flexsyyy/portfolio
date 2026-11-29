import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { facetGeometry } from "./parts";
import { fabricTexture, glowTexture, noiseTexture, woodTexture, wrapTexture } from "./textures";

export const SCREEN_CENTER = new THREE.Vector3(0.35, 1.14, -1.763);
export const SCREEN_W = 0.62;
export const SCREEN_H = 0.349;

const lerp = THREE.MathUtils.lerp;
const V3 = THREE.Vector3;

/** A flat panel with rounded corners and a soft bevel, facing +z (chair back, seat). */
function panelGeometry(w: number, h: number, depth: number, radius: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + radius, y);
  s.lineTo(x + w - radius, y);
  s.absarc(x + w - radius, y + radius, radius, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - radius);
  s.absarc(x + w - radius, y + h - radius, radius, 0, Math.PI / 2, false);
  s.lineTo(x + radius, y + h);
  s.absarc(x + radius, y + h - radius, radius, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + radius);
  s.absarc(x + radius, y + radius, radius, Math.PI, Math.PI * 1.5, false);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/**
 * Talib's room as a cutaway (floor + back wall + left wall), built in code.
 * Units are metres; the floor is centred on the origin. Edges are bevelled and
 * surfaces carry small procedural textures so nothing reads as a bare primitive.
 */
export function buildRoom(screenTexture: THREE.Texture, shadows: boolean) {
  const group = new THREE.Group();
  const std = (color: number, roughness = 0.8, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });

  const wallM = std(0x3a3a41, 0.92);
  wallM.bumpMap = noiseTexture([6, 4]);
  wallM.bumpScale = 0.6;
  const slabM = std(0x141416, 0.8);
  const woodM = new THREE.MeshStandardMaterial({ map: woodTexture([3, 3]), roughness: 0.5 });
  const blackM = std(0x0e0e10, 0.42);
  const satinM = std(0x17171a, 0.3, 0.2);
  const darkM = std(0x1d1d21, 0.55);
  const whiteM = std(0xeaeaed, 0.55);
  const greyM = std(0x5d5d64, 0.7);
  const metalM = std(0x9a9aa2, 0.3, 0.9);
  const goldM = std(0xc2a866, 0.3, 0.9);
  const redM = std(0x9e3434, 0.55);
  const clothM = new THREE.MeshStandardMaterial({ map: fabricTexture("#d3d3d8", [60, 60]), roughness: 0.9 });
  const rugM = new THREE.MeshStandardMaterial({ map: fabricTexture("#25252b", [40, 28]), roughness: 1 });
  const matM = new THREE.MeshStandardMaterial({ map: fabricTexture("#18181c", [30, 12]), roughness: 0.95 });
  const ledM = new THREE.MeshBasicMaterial({ color: 0xc4b3ff, toneMapped: false });

  const mesh = (
    geo: THREE.BufferGeometry,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = group,
  ) => {
    const me = new THREE.Mesh(geo, m);
    me.position.set(x, y, z);
    me.castShadow = shadows;
    me.receiveShadow = shadows;
    parent.add(me);
    return me;
  };
  /** box with bevelled edges */
  const box = (
    w: number,
    h: number,
    d: number,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent?: THREE.Object3D,
    radius = 0.008,
  ) =>
    mesh(
      new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, Math.min(w, h, d) / 2 - 0.0005)),
      m,
      x,
      y,
      z,
      parent,
    );
  const cyl = (
    r: number,
    len: number,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent?: THREE.Object3D,
    r2 = r,
  ) => mesh(new THREE.CylinderGeometry(r, r2, len, 40), m, x, y, z, parent);
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // ---- shell ---------------------------------------------------------------
  box(4.4, 0.14, 4.4, slabM, 0, -0.071, 0);
  const floor = mesh(new THREE.PlaneGeometry(4.26, 4.26), woodM, 0.07, 0.001, 0.07);
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  box(4.4, 2.9, 0.14, wallM, 0, 1.45, -2.13);
  box(0.14, 2.9, 4.4, wallM, -2.13, 1.45, 0);
  box(4.26, 0.09, 0.016, darkM, 0.07, 0.045, -2.052);
  box(0.016, 0.09, 4.26, darkM, -2.052, 0.045, 0.07);
  box(2.5, 0.012, 1.7, rugM, 0.55, 0.007, -0.75, group, 0.005);

  // LED strips along the wall tops, with their light washing down the wall
  mesh(new THREE.BoxGeometry(4.2, 0.03, 0.03), ledM, 0.03, 2.86, -2.045).castShadow = false;
  mesh(new THREE.BoxGeometry(0.03, 0.03, 4.2), ledM, -2.045, 2.86, 0.03).castShadow = false;
  const washM = new THREE.MeshBasicMaterial({
    map: glowTexture(),
    color: 0xa78bfa,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const washBack = mesh(new THREE.PlaneGeometry(4.2, 1.3), washM, 0.03, 2.2, -2.056);
  const washLeft = mesh(new THREE.PlaneGeometry(4.2, 1.3), washM, -2.056, 2.2, 0.03);
  washLeft.rotation.y = Math.PI / 2;
  washBack.castShadow = washLeft.castShadow = false;
  washBack.receiveShadow = washLeft.receiveShadow = false;

  // ---- diamond wall panels behind the desk ---------------------------------
  const cols = 10;
  const rows = 5;
  const size = 0.3;
  box(cols * size + 0.02, rows * size + 0.02, 0.02, whiteM, 0.35, 1.2, -2.05, group, 0.004);
  // kept just off-white with little ambient fill, so the facets keep their shading up close
  const panelM = new THREE.MeshStandardMaterial({
    color: 0xdcdce0,
    roughness: 0.6,
    flatShading: true,
    envMapIntensity: 0.3,
  });
  const panels = new THREE.InstancedMesh(facetGeometry(size, 0.075, 0.07, 0.05), panelM, cols * rows);
  const dummy = new THREE.Object3D();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      dummy.position.set(0.35 + (c - (cols - 1) / 2) * size, 1.2 + (r - (rows - 1) / 2) * size, -2.039);
      dummy.rotation.set(0, 0, (((c * 7 + r * 13) % 4) * Math.PI) / 2);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      panels.setMatrixAt(r * cols + c, dummy.matrix);
    }
  }
  panels.receiveShadow = shadows;
  group.add(panels);

  // ---- floating shelf with the katana --------------------------------------
  box(2.9, 0.07, 0.32, satinM, 0.45, 2.02, -1.9, group, 0.012);
  const katana = new THREE.Group();
  katana.position.set(0.5, 2.2, -1.88);
  group.add(katana);
  for (const x of [-0.62, 0.2]) {
    box(0.035, 0.13, 0.09, satinM, x, -0.08, 0, katana);
    box(0.035, 0.03, 0.03, satinM, x, -0.005, 0.03, katana);
    box(0.035, 0.03, 0.03, satinM, x, -0.005, -0.03, katana);
  }
  const sheathCurve = new THREE.QuadraticBezierCurve3(
    new V3(-0.98, 0.01, 0),
    new V3(-0.3, 0.05, 0),
    new V3(0.34, 0.012, 0),
  );
  const sheathM = std(0x08080a, 0.22, 0.1);
  mesh(new THREE.TubeGeometry(sheathCurve, 48, 0.024, 20), sheathM, 0, 0, 0, katana);
  mesh(new THREE.SphereGeometry(0.024, 20, 12), sheathM, -0.98, 0.01, 0, katana);
  for (const t of [0.12, 0.3, 0.48, 0.66, 0.84]) {
    const p = sheathCurve.getPoint(t);
    mesh(new THREE.BoxGeometry(0.06, 0.013, 0.003), whiteM, p.x, p.y, 0.0245, katana);
    mesh(new THREE.BoxGeometry(0.013, 0.06, 0.003), whiteM, p.x, p.y, 0.0245, katana);
  }
  cyl(0.028, 0.045, redM, 0.33, 0.012, 0, katana).rotation.z = Math.PI / 2;
  cyl(0.06, 0.012, goldM, 0.36, 0.012, 0, katana).rotation.z = Math.PI / 2;
  const handleM = new THREE.MeshStandardMaterial({ map: wrapTexture(), roughness: 0.75 });
  cyl(0.026, 0.4, handleM, 0.566, 0.012, 0, katana).rotation.z = Math.PI / 2;
  cyl(0.028, 0.03, goldM, 0.778, 0.012, 0, katana).rotation.z = Math.PI / 2;

  // ---- trailing plant at the shelf's left end ------------------------------
  const potX = -0.85;
  const potZ = -1.86;
  const rimY = 2.175;
  cyl(0.085, 0.12, whiteM, potX, 2.115, potZ, group, 0.065);
  cyl(0.078, 0.01, std(0x2a211b, 1), potX, 2.172, potZ);
  const vineM = std(0x3f5c38, 0.8);
  const leafGeo = new THREE.SphereGeometry(0.042, 12, 8);
  leafGeo.scale(1, 0.16, 0.62);
  const vineAngles = [1.25, 1.75, 2.3, 2.9, 3.4, 0.8];
  const vineLengths = [0.75, 0.55, 0.95, 0.65, 0.4, 0.5];
  const leafSpots: { p: THREE.Vector3; s: number }[] = [];
  vineAngles.forEach((a, i) => {
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const out = 0.26;
    const len = vineLengths[i];
    const curve = new THREE.CatmullRomCurve3([
      new V3(potX + dx * 0.05, rimY, potZ + dz * 0.05),
      new V3(potX + dx * out * 0.6, rimY + 0.035, potZ + dz * out * 0.6),
      new V3(potX + dx * out, rimY - 0.1, potZ + dz * out),
      new V3(potX + dx * (out + 0.03), rimY - 0.1 - len * 0.5, potZ + dz * (out + 0.02)),
      new V3(potX + dx * (out + 0.01), rimY - 0.1 - len, potZ + dz * (out + 0.03)),
    ]);
    mesh(new THREE.TubeGeometry(curve, 32, 0.005, 6), vineM, 0, 0, 0);
    const n = Math.floor(len / 0.045) + 5;
    for (let k = 0; k < n; k++) {
      const t = 0.08 + (k / n) * 0.92;
      const p = curve.getPoint(t);
      p.x += (rand() - 0.5) * 0.05;
      p.z += (rand() - 0.5) * 0.05;
      leafSpots.push({ p, s: 1.15 - t * 0.5 });
    }
  });
  for (let k = 0; k < 14; k++) {
    const a = rand() * Math.PI * 2;
    const r = rand() * 0.07;
    leafSpots.push({ p: new V3(potX + Math.cos(a) * r, rimY + 0.02 + rand() * 0.04, potZ + Math.sin(a) * r), s: 1.1 });
  }
  const leaves = new THREE.InstancedMesh(leafGeo, std(0xffffff, 0.7), leafSpots.length);
  const leafColor = new THREE.Color();
  leafSpots.forEach((l, i) => {
    dummy.position.copy(l.p);
    dummy.rotation.set(rand() * 1.2 - 0.6, rand() * Math.PI * 2, rand() * 1.2 - 0.6);
    dummy.scale.setScalar(l.s * (0.8 + rand() * 0.4));
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
    leaves.setColorAt(i, leafColor.setHSL(0.3 + rand() * 0.04, 0.26 + rand() * 0.1, 0.24 + rand() * 0.12));
  });
  leaves.castShadow = shadows;
  group.add(leaves);

  // ---- ladder shelf on the left --------------------------------------------
  box(0.14, 2.0, 0.04, satinM, -1.6, 1.2, -2.03);
  for (const y of [0.55, 1.0, 1.45, 1.9]) box(0.52, 0.03, 0.24, satinM, -1.6, y, -1.93, group, 0.01);
  // award: a glass disc on a black base
  box(0.14, 0.03, 0.08, blackM, -1.6, 1.93, -1.93);
  const glassM = new THREE.MeshStandardMaterial({
    color: 0xe8eef5,
    roughness: 0.06,
    metalness: 0.1,
    transparent: true,
    opacity: 0.82,
  });
  cyl(0.1, 0.02, glassM, -1.6, 2.045, -1.93).rotation.x = Math.PI / 2;
  cyl(0.06, 0.022, whiteM, -1.585, 2.05, -1.93).rotation.x = Math.PI / 2;
  // speaker
  box(0.3, 0.17, 0.18, greyM, -1.6, 1.55, -1.93, group, 0.02);
  cyl(0.055, 0.01, darkM, -1.64, 1.55, -1.838).rotation.x = Math.PI / 2;
  cyl(0.018, 0.02, goldM, -1.52, 1.585, -1.835).rotation.x = Math.PI / 2;
  // spare keyboard and a small white box
  box(0.46, 0.022, 0.15, darkM, -1.6, 1.027, -1.92);
  box(0.43, 0.006, 0.12, greyM, -1.6, 1.04, -1.92, group, 0.002);
  box(0.2, 0.03, 0.11, whiteM, -1.6, 0.58, -1.92, group, 0.01);

  // ---- desk ----------------------------------------------------------------
  box(2.0, 0.045, 0.8, blackM, 0.35, 0.747, -1.62, group, 0.012);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) box(0.05, 0.725, 0.05, satinM, 0.35 + sx * 0.93, 0.362, -1.62 + sz * 0.33);
  box(1.86, 0.06, 0.02, satinM, 0.35, 0.66, -1.95);
  box(0.92, 0.004, 0.38, matM, 0.42, 0.772, -1.45, group, 0.002);

  // monitor
  box(0.25, 0.012, 0.17, satinM, 0.35, 0.776, -1.83);
  box(0.05, 0.2, 0.022, satinM, 0.35, 0.88, -1.86);
  box(0.4, 0.2, 0.03, blackM, 0.35, 1.13, -1.8, group, 0.014);
  box(0.65, 0.385, 0.022, blackM, 0.35, 1.14, -1.7755, group, 0.006);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(SCREEN_W, SCREEN_H),
    new THREE.MeshBasicMaterial({ map: screenTexture, toneMapped: false }),
  );
  screen.name = "Screen";
  screen.position.copy(SCREEN_CENTER);
  group.add(screen);

  // keyboard with separate keycaps
  box(0.45, 0.016, 0.15, darkM, 0.32, 0.782, -1.44, group, 0.006);
  const keyCols = 15;
  const keyRows = 5;
  const keys = new THREE.InstancedMesh(
    new RoundedBoxGeometry(0.024, 0.012, 0.024, 2, 0.004),
    std(0xffffff, 0.55),
    keyCols * keyRows,
  );
  const keyColor = new THREE.Color();
  for (let r = 0; r < keyRows; r++) {
    for (let c = 0; c < keyCols; c++) {
      const i = r * keyCols + c;
      dummy.position.set(0.32 + (c - (keyCols - 1) / 2) * 0.0285, 0.796, -1.44 + (r - (keyRows - 1) / 2) * 0.0285);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      keys.setMatrixAt(i, dummy.matrix);
      const accent = (r === 0 && c === 0) || (r === 2 && c === keyCols - 1) || (r === 4 && c > 4 && c < 10);
      keys.setColorAt(i, keyColor.set(accent ? 0x8f6ff0 : (c + r) % 9 === 0 ? 0xcfcfd6 : 0x2c2c33));
    }
  }
  keys.castShadow = shadows;
  group.add(keys);

  // mouse and controller
  mesh(new THREE.SphereGeometry(1, 24, 16), blackM, 0.72, 0.787, -1.43).scale.set(0.03, 0.017, 0.052);
  const pad = new THREE.Group();
  pad.position.set(-0.2, 0.792, -1.4);
  pad.rotation.y = 0.35;
  group.add(pad);
  box(0.14, 0.035, 0.07, darkM, 0, 0, 0, pad, 0.016);
  for (const sx of [-1, 1]) {
    const grip = mesh(new THREE.CapsuleGeometry(0.022, 0.05, 6, 14), darkM, sx * 0.06, -0.004, 0.035, pad);
    grip.rotation.x = Math.PI / 2 - 0.25;
    cyl(0.011, 0.012, greyM, sx * 0.035, 0.022, 0.005, pad);
  }

  // Saturn lamp
  const lampM = new THREE.MeshStandardMaterial({
    color: 0xf4f4f6,
    roughness: 0.35,
    emissive: 0xffe6c4,
    emissiveIntensity: 0,
  });
  cyl(0.07, 0.012, satinM, -0.5, 0.776, -1.72);
  cyl(0.007, 0.2, satinM, -0.5, 0.88, -1.72);
  mesh(new THREE.SphereGeometry(0.065, 40, 28), lampM, -0.5, 1.02, -1.72);
  const ring = mesh(new THREE.TorusGeometry(0.12, 0.008, 14, 80), lampM, -0.5, 1.02, -1.72);
  ring.rotation.set(Math.PI / 2 - 0.4, 0.25, 0);

  // ---- chair ---------------------------------------------------------------
  const chair = new THREE.Group();
  chair.position.set(1.15, 0, -0.75);
  chair.rotation.y = -0.45;
  group.add(chair);
  const frameM = std(0xe4e4e8, 0.45);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = box(0.3, 0.028, 0.045, frameM, Math.cos(a) * 0.15, 0.075, -Math.sin(a) * 0.15, chair, 0.012);
    leg.rotation.y = a;
    mesh(new THREE.SphereGeometry(0.028, 16, 12), blackM, Math.cos(a) * 0.29, 0.03, -Math.sin(a) * 0.29, chair);
  }
  cyl(0.035, 0.12, blackM, 0, 0.14, 0, chair);
  cyl(0.022, 0.22, metalM, 0, 0.31, 0, chair);
  const seat = mesh(panelGeometry(0.5, 0.48, 0.06, 0.07), clothM, 0, 0.47, 0, chair);
  seat.rotation.x = -Math.PI / 2;
  box(0.36, 0.03, 0.3, frameM, 0, 0.425, 0, chair, 0.012);
  const back = new THREE.Group();
  back.position.set(0, 0.5, 0.24);
  back.rotation.x = 0.13;
  chair.add(back);
  box(0.06, 0.34, 0.03, frameM, 0, 0.12, 0.03, back, 0.012);
  mesh(panelGeometry(0.46, 0.6, 0.022, 0.1), clothM, 0, 0.42, 0, back);
  mesh(panelGeometry(0.34, 0.12, 0.03, 0.05), frameM, 0, 0.26, -0.03, back);
  box(0.04, 0.16, 0.025, frameM, 0, 0.76, 0.02, back, 0.01);
  mesh(panelGeometry(0.3, 0.14, 0.035, 0.05), clothM, 0, 0.86, 0.0, back);
  for (const sx of [-1, 1]) {
    box(0.06, 0.03, 0.26, frameM, sx * 0.29, 0.69, 0.0, chair, 0.014);
    box(0.03, 0.2, 0.04, frameM, sx * 0.29, 0.58, 0.06, chair, 0.012);
    box(0.08, 0.025, 0.04, frameM, sx * 0.26, 0.47, 0.06, chair, 0.01);
  }

  // ---- lights --------------------------------------------------------------
  const ambient = new THREE.AmbientLight(0xffffff, 0.45);
  const key = new THREE.DirectionalLight(0xfff4e8, 1.9);
  key.position.set(3.5, 6, 4);
  key.target.position.set(0, 1, -0.6);
  key.castShadow = shadows;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -4;
  key.shadow.camera.right = 4;
  key.shadow.camera.top = 4;
  key.shadow.camera.bottom = -4;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 16;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 5;
  const ledBack = new THREE.PointLight(0xa78bfa, 5, 6, 2);
  ledBack.position.set(0.2, 2.6, -1.5);
  const ledLeft = new THREE.PointLight(0xa78bfa, 5, 6, 2);
  ledLeft.position.set(-1.5, 2.6, 0.2);
  const screenLight = new THREE.PointLight(0xcfc4ff, 0, 3.5, 2);
  screenLight.position.set(0.35, 1.14, -1.35);
  const lampLight = new THREE.PointLight(0xffe2b8, 0, 3, 2);
  lampLight.position.set(-0.5, 1.05, -1.6);
  group.add(ambient, key, key.target, ledBack, ledLeft, screenLight, lampLight);

  return {
    group,
    /** screenOn and night are both 0..1 */
    setState(screenOn: number, night: number) {
      ambient.intensity = lerp(0.45, 0.14, night);
      key.intensity = lerp(1.9, 0.35, night);
      ledBack.intensity = ledLeft.intensity = lerp(5, 16, night);
      washM.opacity = lerp(0.35, 0.8, night);
      screenLight.intensity = screenOn * lerp(1.6, 4.5, night);
      lampLight.intensity = night * 2.2;
      lampM.emissiveIntensity = night * 1.6;
    },
  };
}
