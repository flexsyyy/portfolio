import * as THREE from "three";

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const fragmentShader = /* glsl */ `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform float uOpacity;
uniform float uShift;
uniform vec3 uAccent;
varying vec2 vUv;

vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

void main() {
  float aspect = uRes.x / uRes.y;
  vec2 p = vUv;
  p.x *= aspect;
  vec2 m = uMouse;
  m.x *= aspect;

  vec2 q = p * 1.5 + vec2(uTime * 0.014, uTime * 0.009 + uShift);
  float n = snoise(q) * 0.62 + snoise(q * 2.03 + 7.1) * 0.2;

  // the cursor is a hill: it pushes the contour lines outwards
  float d = distance(p, m);
  float bump = exp(-d * d * 9.0);
  float v = (n + bump * 0.42) * 5.0;

  float fw = max(fwidth(v), 0.0005);
  float dist = abs(fract(v - 0.5) - 0.5);
  float line = 1.0 - smoothstep(0.7, 1.7, dist / fw);

  float id = floor(v + 0.5);
  if (mod(id, 3.0) < 0.5) {
    line *= step(0.45, fract((p.x + p.y * 1.3) * 22.0));
  }

  vec3 bg = vec3(0.039);
  vec3 col = mix(vec3(0.93), uAccent, clamp(bump * 1.1, 0.0, 1.0));
  float a = clamp(line * uOpacity * (1.0 + bump * 2.2), 0.0, 1.0);
  gl_FragColor = vec4(mix(bg, col, a), 1.0);
}`;

export function createTopo() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = {
    uRes: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    uOpacity: { value: 0.2 },
    uShift: { value: 0 },
    // raw sRGB values of #a78bfa (this pass skips colour management)
    uAccent: { value: new THREE.Vector3(0.655, 0.545, 0.98) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { scene, camera, uniforms };
}
