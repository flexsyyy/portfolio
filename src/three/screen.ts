import * as THREE from "three";
import { clamp01 } from "./parts";

const MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';
const DISPLAY = '"Space Grotesk", system-ui, sans-serif';
const BOOT = [
  "TALIB OS v1.0",
  "memory check ............ ok",
  "loading projects ........ ok",
  "turning on the LEDs ..... ok",
];

/** The monitor's picture, drawn on a 2D canvas and used as a texture. */
export function createScreen(text: { name: string; tagline: string; email: string }) {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  let key = "";

  const hi = `Hi, I am ${text.name}`;

  function cursor(x: number, y: number, h: number, on: boolean) {
    if (!on) return;
    ctx.fillStyle = "#a78bfa";
    ctx.fillRect(x, y - h * 0.82, h * 0.5, h);
  }

  function wallpaper() {
    ctx.fillStyle = "#0b0b0d";
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = "#141417";
    ctx.fillRect(0, 0, 1280, 58);
    ctx.fillStyle = "#8a8a8a";
    ctx.font = `20px ${MONO}`;
    ctx.textAlign = "center";
    ctx.fillText("talib os  ·  ~/work", 640, 37);
    ctx.textAlign = "left";
  }

  function draw(u: number, contact: boolean, time: number) {
    const blink = Math.floor(time * 2) % 2 === 0;
    let state: string;
    let n = 0;
    let n2 = 0;
    if (contact) state = "contact";
    else if (u < 1.55) state = "off";
    else if (u < 2.0) {
      state = "boot";
      n = 1 + Math.floor(clamp01((u - 1.55) / 0.45) * (BOOT.length - 0.01));
    } else if (u < 2.86) {
      state = "hi";
      n = Math.round(clamp01((u - 2.0) / 0.38) * hi.length);
      n2 = Math.round(clamp01((u - 2.42) / 0.3) * text.tagline.length);
    } else state = "desktop";

    const k = `${state}:${n}:${n2}:${state === "off" || state === "desktop" ? 0 : blink}`;
    if (k === key) return;
    key = k;

    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    if (state === "desktop") {
      wallpaper();
    } else {
      ctx.fillStyle = state === "off" ? "#050506" : "#08080a";
      ctx.fillRect(0, 0, 1280, 720);
    }

    if (state === "off") {
      const g = ctx.createLinearGradient(0, 0, 1280, 720);
      g.addColorStop(0, "rgba(255,255,255,0.05)");
      g.addColorStop(0.45, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1280, 720);
    } else if (state === "boot") {
      ctx.font = `30px ${MONO}`;
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = i === 0 ? "#a78bfa" : "#cfcfd4";
        ctx.fillText(BOOT[i], 80, 120 + i * 56);
      }
      cursor(80, 120 + n * 56, 30, blink);
    } else if (state === "hi") {
      // the greeting is set in the display face, large and tightly tracked
      ctx.font = `500 128px ${DISPLAY}`;
      ctx.letterSpacing = "-5px";
      ctx.fillStyle = "#ededed";
      const typed = hi.slice(0, n);
      ctx.fillText(typed, 96, 356);
      if (n2 === 0 && blink) {
        ctx.fillStyle = "#a78bfa";
        ctx.fillRect(96 + ctx.measureText(typed).width + 14, 262, 6, 104);
      }
      ctx.letterSpacing = "0px";
      ctx.font = `30px ${MONO}`;
      ctx.fillStyle = "#8a8a8a";
      const t2 = text.tagline.slice(0, n2);
      ctx.fillText(t2, 102, 436);
      if (n2 > 0) cursor(102 + ctx.measureText(t2).width + 10, 436, 30, blink);
    } else if (state === "contact") {
      ctx.font = `600 64px ${MONO}`;
      ctx.fillStyle = "#ededed";
      const line = "> let's build something";
      ctx.fillText(line, 90, 350);
      cursor(90 + ctx.measureText(line).width + 14, 350, 64, blink);
      ctx.font = `30px ${MONO}`;
      ctx.fillStyle = "#a78bfa";
      ctx.fillText(text.email, 96, 430);
    }
    texture.needsUpdate = true;
  }

  return {
    texture,
    draw,
    invalidate() {
      key = "";
    },
  };
}
