import * as THREE from "three";

/**
 * A small stylised character (hoodie, swept-up hair, big head) built from
 * smooth primitives. Origin at the feet, facing +z, about 1.3 units tall.
 * `pose(stride, moving, time)` drives the walk: stride is distance walked,
 * moving is 0..1 (0 = standing still), glance is how far he turns his head to his right
 * (towards a camera walking beside him) while walking.
 */
export function buildCharacter() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.scale.setScalar(0.95);

  const std = (color: number, roughness = 0.7) => new THREE.MeshStandardMaterial({ color, roughness });
  const skinM = std(0xd9a47e, 0.6);
  const hoodieM = std(0xe2e2e8, 0.85);
  const accentM = std(0x8f6ff0, 0.6);
  const pantsM = std(0x262a38, 0.8);
  const shoeM = std(0xf3f3f6, 0.5);
  const hairM = std(0x2a1b15, 0.5);
  const hairLightM = std(0x4d3325, 0.5);
  const eyeM = std(0xffffff, 0.25);
  const darkM = std(0x1b1412, 0.4);

  const add = (
    geo: THREE.BufferGeometry,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D,
    scale?: [number, number, number],
  ) => {
    const me = new THREE.Mesh(geo, m);
    me.position.set(x, y, z);
    if (scale) me.scale.set(...scale);
    parent.add(me);
    return me;
  };
  const ball = (r: number) => new THREE.SphereGeometry(r, 28, 20);
  const pill = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 8, 18);

  // legs (pivot at the hip) with chunky sneakers
  const legs = [-1, 1].map((side) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.09, 0.44, 0);
    add(pill(0.072, 0.24), pantsM, 0, -0.19, 0, leg);
    add(ball(1), shoeM, 0, -0.39, 0.04, leg, [0.085, 0.062, 0.14]);
    add(ball(1), accentM, 0, -0.425, 0.04, leg, [0.088, 0.03, 0.145]);
    body.add(leg);
    return leg;
  });

  // hoodie
  add(pill(0.19, 0.2), hoodieM, 0, 0.66, 0, body, [1, 1, 0.86]);
  add(new THREE.TorusGeometry(0.168, 0.036, 12, 40), hoodieM, 0, 0.475, 0, body, [1, 0.86, 1]).rotation.x =
    Math.PI / 2;
  add(pill(0.045, 0.14), hoodieM, 0, 0.57, 0.15, body, [1, 1, 0.5]).rotation.z = Math.PI / 2;
  add(ball(1), hoodieM, 0, 0.9, -0.1, body, [0.2, 0.13, 0.15]);
  add(new THREE.TorusGeometry(0.125, 0.034, 12, 40), accentM, 0, 0.875, 0.005, body).rotation.x = Math.PI / 2 + 0.3;
  for (const side of [-1, 1]) add(pill(0.008, 0.1), eyeM, side * 0.05, 0.76, 0.168, body);

  // arms (pivot at the shoulder)
  const arms = [-1, 1].map((side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.235, 0.8, 0);
    arm.rotation.z = side * 0.14;
    add(pill(0.062, 0.22), hoodieM, 0, -0.16, 0, arm);
    add(new THREE.TorusGeometry(0.056, 0.02, 10, 28), hoodieM, 0, -0.31, 0, arm).rotation.x = Math.PI / 2;
    add(ball(0.058), skinM, 0, -0.36, 0, arm);
    body.add(arm);
    return arm;
  });

  // head
  const head = new THREE.Group();
  head.position.set(0, 1.03, 0);
  body.add(head);
  add(ball(0.215), skinM, 0, 0, 0, head, [1, 1.03, 0.98]);
  add(pill(0.07, 0.05), skinM, 0, -0.2, 0, head);
  const eyes = new THREE.Group();
  head.add(eyes);
  for (const side of [-1, 1]) {
    add(ball(0.045), skinM, side * 0.212, -0.015, 0, head, [0.6, 1, 0.8]);
    add(ball(0.052), eyeM, side * 0.086, 0.015, 0.178, eyes, [1, 1.12, 0.5]);
    add(ball(0.03), darkM, side * 0.086, 0.012, 0.201, eyes, [1, 1.1, 0.5]);
    add(ball(0.009), eyeM, side * 0.086 + 0.011, 0.026, 0.215, eyes);
    add(pill(0.011, 0.07), hairM, side * 0.088, 0.098, 0.196, head).rotation.z = Math.PI / 2 - side * 0.16;
  }
  add(ball(0.028), std(0xcd9470, 0.6), 0, -0.038, 0.212, head);
  const smile = add(new THREE.TorusGeometry(0.042, 0.007, 8, 20, Math.PI), darkM, 0, -0.085, 0.192, head);
  smile.rotation.set(-0.25, 0, Math.PI);

  // hair: a cap over the back of the head, then lumps swept up and to one side
  const cap = add(new THREE.SphereGeometry(0.226, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.56), hairM, 0, 0.012, -0.012, head);
  cap.rotation.x = -0.42;
  const lumps: [number, number, number, number, boolean][] = [
    [-0.085, 0.205, 0.105, 0.095, false],
    [0.01, 0.245, 0.115, 0.105, true],
    [0.105, 0.225, 0.085, 0.095, false],
    [-0.02, 0.285, 0.04, 0.105, false],
    [0.085, 0.275, 0.0, 0.1, true],
    [-0.1, 0.225, 0.0, 0.095, false],
    [0.02, 0.255, -0.085, 0.11, false],
    [0.12, 0.215, -0.06, 0.09, false],
  ];
  for (const [x, y, z, r, light] of lumps) {
    add(ball(r), light ? hairLightM : hairM, x, y, z, head, [1, 0.82, 1.05]).rotation.set(-0.3, 0, -0.25);
  }

  root.traverse((o) => {
    o.castShadow = true;
  });

  return {
    root,
    pose(stride: number, moving: number, time: number, glance = 1) {
      const swing = Math.sin(stride * 5.6) * moving;
      legs[0].rotation.x = swing * 0.75;
      legs[1].rotation.x = -swing * 0.75;
      arms[0].rotation.x = -swing * 0.6;
      arms[1].rotation.x = swing * 0.6;
      body.position.y = Math.abs(Math.cos(stride * 5.6)) * 0.03 * moving + Math.sin(time * 2) * 0.006;
      body.rotation.z = swing * 0.04;
      body.rotation.x = 0.06 * moving;
      // looks around while standing; while walking he glances to his right, where the camera is
      head.rotation.y = Math.sin(time * 0.55) * 0.5 * (1 - moving * 0.8) - 0.4 * moving * glance;
      head.rotation.x = Math.sin(time * 0.8) * 0.05;
      eyes.scale.y = time % 3.7 < 0.12 ? 0.1 : 1;
    },
  };
}
