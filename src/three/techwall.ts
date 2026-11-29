import * as THREE from "three";
import { clamp01 } from "./parts";

const MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';
const TILE_W = 2.2;
const TILE_H = 0.72;
const GAP = 0.14;
const CELL_W = 512;
const CELL_H = 168;
const ATLAS_COLS = 4;

type Label = { text: string; category: boolean };
type Tile = { root: THREE.Group; x: number; y: number; dist: number };

/**
 * The skills wall: one bevelled tile per tool, one row per skill group, the group name
 * in accent on the first tile of each row. Labels are drawn into one canvas atlas.
 */
export function buildTechWall(skills: { category: string; items: string[] }[], center: THREE.Vector3) {
  const labels: Label[] = [];
  const rows = skills.map((g) => {
    const row: number[] = [];
    for (const l of [{ text: g.category, category: true }, ...g.items.map((text) => ({ text, category: false }))]) {
      row.push(labels.length);
      labels.push(l);
    }
    return row;
  });

  const atlasRows = Math.ceil(labels.length / ATLAS_COLS);
  const canvas = document.createElement("canvas");
  canvas.width = CELL_W * ATLAS_COLS;
  canvas.height = CELL_H * atlasRows;
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    labels.forEach((l, i) => {
      const x = (i % ATLAS_COLS) * CELL_W;
      const y = Math.floor(i / ATLAS_COLS) * CELL_H;
      ctx.fillStyle = l.category ? "#17131f" : "#111114";
      ctx.fillRect(x, y, CELL_W, CELL_H);
      ctx.strokeStyle = l.category ? "#a78bfa" : "#34343c";
      ctx.lineWidth = 4;
      ctx.strokeRect(x + 6, y + 6, CELL_W - 12, CELL_H - 12);
      const text = l.category ? l.text.toUpperCase() : l.text;
      let size = l.category ? 38 : 50;
      const weight = l.category ? 600 : 500;
      ctx.font = `${weight} ${size}px ${MONO}`;
      while (ctx.measureText(text).width > CELL_W - 64 && size > 20) {
        size -= 2;
        ctx.font = `${weight} ${size}px ${MONO}`;
      }
      ctx.fillStyle = l.category ? "#b9a5ff" : "#ededed";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, x + CELL_W / 2, y + CELL_H / 2 + 2);
    });
    texture.needsUpdate = true;
  }
  draw();

  // the label sits just proud of the tile; polygon offset keeps it from z-fighting at distance
  const faceM = new THREE.MeshBasicMaterial({
    map: texture,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const bodyM = new THREE.MeshStandardMaterial({ color: 0x18181d, roughness: 0.45, metalness: 0.25 });
  const bodyGeo = new THREE.BoxGeometry(TILE_W, TILE_H, 0.24);

  const group = new THREE.Group();
  group.position.copy(center);
  const tiles: Tile[] = [];
  const pitchX = TILE_W + GAP;
  const pitchY = TILE_H + GAP * 1.6;
  rows.forEach((row, r) => {
    const y = ((rows.length - 1) / 2 - r) * pitchY;
    row.forEach((li, c) => {
      const x = (c - (row.length - 1) / 2) * pitchX;
      const face = new THREE.PlaneGeometry(TILE_W, TILE_H);
      const col = li % ATLAS_COLS;
      const ar = Math.floor(li / ATLAS_COLS);
      const uv = face.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) {
        uv.setXY(k, (col + uv.getX(k)) / ATLAS_COLS, 1 - (ar + 1 - uv.getY(k)) / atlasRows);
      }
      const root = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, bodyM);
      const front = new THREE.Mesh(face, faceM);
      front.position.z = 0.14;
      root.add(body, front);
      group.add(root);
      tiles.push({ root, x, y, dist: Math.hypot(x / pitchX, y / pitchY) });
    });
  });

  /** reveal grows from 0 (all hidden) outwards; (hx, hy) is the pointer on the wall plane */
  function layout(reveal: number, hx: number, hy: number, time: number) {
    for (const t of tiles) {
      const d = Math.hypot((t.x - hx) / pitchX, (t.y - hy) / pitchY);
      const lift = 0.45 * Math.exp((-d * d) / 0.9) + 0.05 * Math.sin(d * 1.9 - time * 2.6) * Math.exp(-d * 0.45);
      const e = 1 - Math.pow(1 - clamp01(reveal - t.dist * 0.16), 3);
      t.root.position.set(t.x, t.y, lift - (1 - e) * 1.5);
      t.root.rotation.set((1 - e) * Math.PI * 0.5, 0, 0);
      t.root.scale.setScalar(Math.max(0.001, e));
    }
  }
  layout(0, 999, 999, 0);

  return { group, layout, invalidate: draw };
}
