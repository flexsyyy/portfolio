import * as THREE from "three";

/** Small procedural textures drawn on a canvas, so the room needs no image files. */
function canvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, size: number, rand: () => number) => void,
  repeat: [number, number] = [1, 1],
  color = true,
) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  draw(canvas.getContext("2d")!, size, rand);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  if (color) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Dark wood planks with staggered joints and fine grain. */
export function woodTexture(repeat: [number, number]) {
  return canvasTexture(
    1024,
    (ctx, size, rand) => {
      const rows = 8;
      const h = size / rows;
      for (let r = 0; r < rows; r++) {
        let x = -rand() * size * 0.5;
        while (x < size) {
          const w = size * (0.35 + rand() * 0.3);
          const l = 16 + rand() * 3.5;
          ctx.fillStyle = `hsl(${22 + rand() * 8} ${16 + rand() * 8}% ${l}%)`;
          ctx.fillRect(x, r * h, w, h);
          for (let i = 0; i < 26; i++) {
            ctx.fillStyle = `rgba(${rand() > 0.5 ? "255,235,215" : "0,0,0"},${0.02 + rand() * 0.05})`;
            ctx.fillRect(x, r * h + rand() * h, w, 1 + rand() * 1.5);
          }
          ctx.fillStyle = "rgba(0,0,0,0.55)";
          ctx.fillRect(x + w - 2, r * h, 2, h);
          x += w;
        }
        ctx.fillStyle = "rgba(0,0,0,0.6)";
        ctx.fillRect(0, r * h, size, 2);
      }
    },
    repeat,
  );
}

/** Soft grey speckle for bump maps (painted walls, fabric). */
export function noiseTexture(repeat: [number, number], grain = 2) {
  return canvasTexture(
    256,
    (ctx, size, rand) => {
      ctx.fillStyle = "#808080";
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 9000; i++) {
        const v = Math.floor(90 + rand() * 80);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rand() * size, rand() * size, grain, grain);
      }
    },
    repeat,
    false,
  );
}

/** Woven cloth: a base colour with a fine cross-hatch. */
export function fabricTexture(base: string, repeat: [number, number]) {
  return canvasTexture(
    128,
    (ctx, size) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < size; i += 4) {
        ctx.fillStyle = "rgba(255,255,255,0.05)";
        ctx.fillRect(i, 0, 1, size);
        ctx.fillStyle = "rgba(0,0,0,0.16)";
        ctx.fillRect(0, i, size, 1);
      }
    },
    repeat,
  );
}

/** Katana handle wrap: purple cord crossing over white ray skin. */
export function wrapTexture() {
  return canvasTexture(
    128,
    (ctx, size) => {
      ctx.fillStyle = "#7c5ce6";
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = "#f1f1f4";
      const d = size / 4;
      for (let y = 0; y <= size; y += d) {
        for (let x = (y / d) % 2 ? d / 2 : 0; x <= size; x += d) {
          ctx.beginPath();
          ctx.moveTo(x, y - d * 0.3);
          ctx.lineTo(x + d * 0.2, y);
          ctx.lineTo(x, y + d * 0.3);
          ctx.lineTo(x - d * 0.2, y);
          ctx.fill();
        }
      }
    },
    [1, 5],
  );
}

/** Light spilling down a wall from an LED strip (white; tint it with the material). */
export function glowTexture() {
  const tex = canvasTexture(64, (ctx, size) => {
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(255,255,255,0.4)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
