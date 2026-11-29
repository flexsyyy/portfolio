import * as THREE from "three";

const vertexShader = /* glsl */ `
uniform float uScroll;
uniform float uTime;
uniform float uRise;
uniform vec2 uOrigin;
varying vec3 vWorld;
varying float vDist;

// Ground height around the lane. The lane itself (|dx| < ~2.5) stays flat for the walker;
// ripples roll beside it and low-poly ridges rise further out, all scrolling towards the camera.
float waveHeight(vec2 p) {
  float dx = p.x - uOrigin.x;
  float zz = p.y - uOrigin.y - uScroll;
  float ax = abs(dx);
  float lane = smoothstep(2.5, 6.0, ax);
  float side = smoothstep(5.0, 16.0, ax);
  float ripple = 0.32 * sin(zz * 0.55 + uTime * 1.6) * sin(dx * 0.7 + uTime * 0.9);
  float pk1 = 1.0 - abs(sin(zz * 0.13 + dx * 0.21));
  float pk2 = 1.0 - abs(sin(zz * 0.07 - dx * 0.09 + 1.7));
  float ridge = 1.2 + 4.2 * pk1 * pk1 * pk2 + 0.12 * max(0.0, ax - 16.0);
  float swell = 0.6 * sin(uTime * 0.7 + zz * 0.19 + dx * 0.15);
  return (lane * ripple + side * (ridge + swell)) * uRise;
}

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  world.y += waveHeight(world.xz);
  vWorld = world.xyz;
  vec4 mv = viewMatrix * world;
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const fragmentShader = /* glsl */ `
precision highp float;
uniform float uScroll;
uniform float uRise;
uniform vec2 uOrigin;
uniform float uNear;
uniform float uFar;
varying vec3 vWorld;
varying float vDist;

float gridLine(float v) {
  float fw = max(fwidth(v), 0.0008);
  float d = abs(fract(v - 0.5) - 0.5);
  return (1.0 - smoothstep(0.6, 1.6, d / fw)) * (1.0 - smoothstep(0.25, 0.6, fw));
}

void main() {
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  float diff = clamp(dot(n, normalize(vec3(-0.35, 0.8, 0.45))), 0.0, 1.0);
  vec2 g = vec2(vWorld.x - uOrigin.x, vWorld.z - uOrigin.y - uScroll) / 2.0;
  float line = max(gridLine(g.x), gridLine(g.y));
  float fog = 1.0 - smoothstep(uNear, uFar, vDist);
  vec3 bg = vec3(0.039);
  vec3 face = vec3(0.012 + 0.05 * diff * diff);
  vec3 ink = vec3(0.46, 0.45, 0.52);
  vec3 col = mix(face, ink, line * (0.35 + 0.65 * diff) * uRise);
  gl_FragColor = vec4(mix(bg, col, fog), 1.0);
}`;

/**
 * Black, wire-gridded ground that rolls towards the camera like a treadmill: a flat lane
 * down the middle for the walker, swells and ridges either side. `origin` is the walker's
 * feet; the field runs off ahead of them along -z.
 */
export function buildWaves(origin: THREE.Vector3, mobile: boolean) {
  const seg = mobile ? 110 : 190;
  const geo = new THREE.PlaneGeometry(170, 170, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const uniforms = {
    uScroll: { value: 0 },
    uTime: { value: 0 },
    uRise: { value: 0 },
    uOrigin: { value: new THREE.Vector2(origin.x, origin.z) },
    uNear: { value: 26 },
    uFar: { value: 105 },
  };
  const mesh = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader }),
  );
  mesh.position.set(origin.x, origin.y, origin.z - 60);
  // the shader moves vertices, so the flat bounding sphere is not to be trusted
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    mesh,
    update(scroll: number, time: number, rise: number) {
      uniforms.uScroll.value = scroll;
      uniforms.uTime.value = time;
      uniforms.uRise.value = rise;
      mesh.visible = rise > 0.001;
    },
  };
}
