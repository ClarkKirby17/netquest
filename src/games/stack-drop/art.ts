import * as Phaser from "phaser";
import { canvasTexture } from "../core/art";
import { ball, glint, glow, lin, line, metal, OUT, rad, rgba, rrect, shape, type Ctx } from "../core/paint";
import type { Layer } from "@/lib/skill/stack-drop";

/* ══════════════════════════════════════════════════════════════
   STACK DROP ART: a packet factory, painted at 2× (scale 0.5)

   The back wall (panels, pipes, a status strip), the crane trolley and
   claw, the conveyor with turning rollers, two discard bins, and the
   pieces themselves: layer-coloured blocks with the header's name and
   detail painted on (generated as needed). Small icons for the scenario
   card: PC, switch, router, server.
   ══════════════════════════════════════════════════════════════ */

export const ART_SCALE = 0.5;

export const LAYER_COLOR: Record<Layer, [string, string, number]> = {
  app: ["#b48cff", "#5a2aa8", 0x9b6bff],
  transport: ["#ffbf6a", "#b8600a", 0xff9a2e],
  network: ["#7dffb0", "#1f8a4a", 0x3ddc84],
  link: ["#8ab8ff", "#1f4aa8", 0x3d8bff],
};

function text(c: Ctx, s: string, x: number, y: number, size: number, color: string, weight = 900, maxW?: number) {
  c.fillStyle = color;
  c.font = `${weight} ${size}px Inter, Arial, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  if (maxW) {
    let sz = size;
    while (c.measureText(s).width > maxW && sz > 9) {
      sz -= 1;
      c.font = `${weight} ${sz}px Inter, Arial, sans-serif`;
    }
  }
  c.fillText(s, x, y);
}

/** A piece (or the data block), w × 140 at 2×. */
function block(c: Ctx, w: number, layer: Layer, title: string, detail: string, tag: string) {
  const [light, dark] = LAYER_COLOR[layer];
  const h = 140;
  rrect(c, 4, 6, w - 8, h - 10, 16, "rgba(0,0,0,.35)", null);
  rrect(c, 2, 2, w - 6, h - 12, 16, lin(c, 0, 2, 0, h - 10, [[0, rgba(light, 1)], [0.12, light], [0.55, dark], [1, "#0a0e18"]]), OUT, 4);
  /* Bevel + bolts + a "bit" stripe. */
  rrect(c, 12, 10, w - 26, 10, 5, "rgba(255,255,255,.35)", null);
  for (const [x, y] of [[16, 30], [w - 20, 30], [16, h - 30], [w - 20, h - 30]]) ball(c, x, y, 4, "#c8d2e6", OUT, 1.5);
  for (let i = 0; i < Math.floor((w - 40) / 14); i++) rrect(c, 20 + i * 14, h - 26, 8, 6, 2, i % 3 ? "rgba(255,255,255,.35)" : "rgba(0,0,0,.35)", null);
  text(c, tag, w / 2, 32, 15, "rgba(255,255,255,.75)", 900);
  text(c, title, w / 2, 64, 24, "#ffffff", 900, w - 30);
  text(c, detail, w / 2, 94, 18, "#f4f8ff", 700, w - 26);
  glint(c, 24, 18, 5, 0.6);
}

/** Makes (once) and returns the texture key for a piece. */
export function pieceTexture(scene: Phaser.Scene, w: number, layer: Layer, title: string, detail: string, tag: string) {
  const key = `sd-p-${w}-${layer}-${title}-${detail}-${tag}`;
  canvasTexture(scene, key, w * 2, 140, (c) => block(c, w * 2, layer, title, detail, tag));
  return key;
}

function wall(c: Ctx) {
  rrect(c, 0, 0, 256, 256, 0, lin(c, 0, 0, 0, 256, [[0, "#101828"], [1, "#0a101c"]]), null);
  rrect(c, 8, 8, 240, 240, 10, lin(c, 0, 8, 0, 248, [[0, "#18233a"], [1, "#0e1626"]]), "#22314e", 3);
  for (let i = 0; i < 4; i++) rrect(c, 24, 30 + i * 52, 208, 30, 6, "rgba(0,0,0,.25)", "#1c2a44", 2);
  for (let i = 0; i < 6; i++) glow(c, i % 2 ? "#3ddc84" : "#2fd6ff", 6, () => ball(c, 40 + i * 34, 238, 3, i % 2 ? "#7dffb0" : "#9fe8ff", null));
}

function claw(c: Ctx, open: boolean) {
  /* Trolley on the rail, cable, claw head with two fingers. */
  rrect(c, 20, 0, 120, 40, 8, metal(c, 20, 120, "#ffd23d"), OUT, 3);
  for (const x of [40, 120]) ball(c, x, 40, 10, metal(c, x - 10, 20), OUT, 2.5);
  line(c, [[80, 40], [80, 90]], "#2a3346", 8);
  line(c, [[80, 40], [80, 90]], "#8a96ae", 3);
  rrect(c, 46, 86, 68, 30, 8, lin(c, 0, 86, 0, 116, [[0, "#ffe27a"], [1, "#b8901a"]]), OUT, 3);
  rrect(c, 56, 92, 48, 8, 3, "rgba(255,255,255,.4)", null);
  const spread = open ? 22 : 0;
  for (const d of [-1, 1]) {
    shape(c, [[80 + d * 30, 112], [80 + d * (40 + spread), 140], [80 + d * (30 + spread), 156], [80 + d * (22 + spread * 0.6), 142], [80 + d * 20, 116]], lin(c, 0, 112, 0, 156, [[0, "#c8d2e6"], [1, "#5a6478"]]), OUT, 3);
  }
  glow(c, "#2fd6ff", 8, () => ball(c, 80, 100, 4, "#bff6ff", null));
}

function roller(c: Ctx, f: number) {
  rrect(c, 0, 0, 64, 40, 0, lin(c, 0, 0, 0, 40, [[0, "#2a3346"], [1, "#0e1420"]]), null);
  ball(c, 32, 16, 13, metal(c, 19, 26, "#5a6478"), OUT, 2.5);
  c.save();
  c.translate(32, 16);
  c.rotate((f * Math.PI) / 4);
  line(c, [[-10, 0], [10, 0]], "#1a1f2a", 3);
  c.restore();
  rrect(c, 0, 30, 64, 10, 0, "#ffd23d", null);
  for (let i = 0; i < 4; i++) shape(c, [[i * 16 + ((f * 4) % 16), 30], [i * 16 + 8 + ((f * 4) % 16), 30], [i * 16 + ((f * 4) % 16), 40], [i * 16 - 8 + ((f * 4) % 16), 40]], "#1a1f2a", null);
}

function bin(c: Ctx) {
  shape(c, [[10, 30], [190, 30], [176, 200], [24, 200]], lin(c, 0, 30, 0, 200, [[0, "#5a3a3a"], [1, "#2a1414"]]), OUT, 4);
  rrect(c, 2, 16, 196, 24, 6, lin(c, 0, 16, 0, 40, [[0, "#ff6b6b"], [1, "#a8202a"]]), OUT, 3);
  for (let i = 0; i < 4; i++) line(c, [[48 + i * 34, 60], [50 + i * 32, 180]], "rgba(0,0,0,.35)", 6);
  text(c, "DISCARD", 100, 110, 26, "#ffd0d0");
  glint(c, 30, 24, 5, 0.6);
}

function pc(c: Ctx) {
  rrect(c, 6, 6, 52, 36, 4, lin(c, 0, 6, 0, 42, [[0, "#3a4a66"], [1, "#141c2c"]]), OUT, 2.5);
  rrect(c, 11, 11, 42, 26, 2, lin(c, 0, 11, 0, 37, [[0, "#5ad1ff"], [1, "#1f5c9a"]]), null);
  rrect(c, 24, 42, 16, 8, 1, "#8a96ae", OUT, 1.5);
  rrect(c, 14, 50, 36, 6, 2, "#c8d2e6", OUT, 1.5);
}

function router(c: Ctx) {
  ball(c, 32, 32, 26, rad(c, 32, 32, 26, [[0, "#5ad1ff"], [1, "#1f5c9a"]], 24, 22), OUT, 3);
  line(c, [[16, 32], [48, 32]], "#ffffff", 4);
  line(c, [[32, 16], [32, 48]], "#ffffff", 4);
  for (const [x, y, dx, dy] of [[48, 32, -6, -5], [48, 32, -6, 5], [16, 32, 6, -5], [16, 32, 6, 5]]) line(c, [[x, y], [x + dx, y + dy]], "#ffffff", 4);
}

function server(c: Ctx) {
  rrect(c, 14, 4, 36, 56, 5, lin(c, 14, 0, 50, 0, [[0, "#4a566e"], [1, "#141c2c"]]), OUT, 2.5);
  for (let i = 0; i < 4; i++) {
    rrect(c, 18, 9 + i * 12, 28, 8, 2, "#0c1018", null);
    glow(c, "#3ddc84", 4, () => ball(c, 42, 13 + i * 12, 1.8, "#7dffb0", null));
  }
}

function sw(c: Ctx) {
  rrect(c, 4, 20, 56, 24, 5, lin(c, 0, 20, 0, 44, [[0, "#5ad1ff"], [1, "#1f5c9a"]]), OUT, 2.5);
  for (const d of [-1, 1]) {
    line(c, [[32 - 12, 28 + (d < 0 ? 0 : 8)], [32 + 12, 28 + (d < 0 ? 0 : 8)]], "#ffffff", 3);
  }
}

export function makeArt(scene: Phaser.Scene) {
  canvasTexture(scene, "sd-wall", 256, 256, wall);
  canvasTexture(scene, "sd-claw", 320, 160, (c) => {
    claw(c, false);
    c.save();
    c.translate(160, 0);
    claw(c, true);
    c.restore();
  }, [{ name: "shut", x: 0, y: 0, w: 160, h: 160 }, { name: "open", x: 160, y: 0, w: 160, h: 160 }]);
  canvasTexture(scene, "sd-roller", 256, 40, (c) => [0, 1, 2, 3].forEach((f) => {
    c.save();
    c.translate(f * 64, 0);
    roller(c, f);
    c.restore();
  }), [0, 1, 2, 3].map((f) => ({ name: `r-${f}`, x: f * 64, y: 0, w: 64, h: 40 })));
  canvasTexture(scene, "sd-bin", 200, 210, bin);
  canvasTexture(scene, "sd-pc", 64, 64, pc);
  canvasTexture(scene, "sd-router", 64, 64, router);
  canvasTexture(scene, "sd-server", 64, 64, server);
  canvasTexture(scene, "sd-switch", 64, 64, sw);
  canvasTexture(scene, "sd-px", 4, 4, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 4, 4);
  });
}
