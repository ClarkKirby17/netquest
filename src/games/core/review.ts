import * as Phaser from "phaser";
import type { GameBridge } from "./bridge";

/* ══════════════════════════════════════════════════════════════
   END-OF-RUN REVIEW (shared by the module games)

   The module games are final assessments: during play a mistake only
   says it was wrong. The working is shown here, once the run is over
   and nothing can change the grade: one card per mistake, with what
   the player did, what was right, and why.

   Drawn in world space over whatever the camera shows. Keys: ← →
   page, Enter / Space / E next or finish. Mouse / touch: the buttons,
   or the game's Interact button (next / finish).
   ══════════════════════════════════════════════════════════════ */

export type ReviewItem = { title: string; yours: string; right: string; why: string };

export function showReview(scene: Phaser.Scene, bridge: GameBridge, items: ReviewItem[], total: number, onDone: () => void) {
  const cam = scene.cameras.main;
  const v = cam.worldView;
  const z = cam.zoom || 1;
  /* Leave the top strip for the page's own HUD. */
  const top = v.y + Math.min(96, cam.height * 0.12) / z;
  const h = v.y + v.height - top - 16 / z;
  const w = Math.min(v.width - 32 / z, 780);
  const cx = v.x + v.width / 2;
  const y0 = top + 4;
  const s = Math.max(1, 1 / z) * 1; // text stays readable when the camera is zoomed out
  const depth = 100000;
  const root = scene.add.container(0, 0).setDepth(depth);
  const dim = scene.add.rectangle(v.centerX, v.centerY, v.width + 400, v.height + 400, 0x02040a, 0.78).setInteractive();
  const panel = scene.add.graphics();
  panel.fillStyle(0x070b18, 0.98).fillRoundedRect(cx - w / 2, y0, w, h, 14).lineStyle(2, 0xffd23d, 0.85).strokeRoundedRect(cx - w / 2, y0, w, h, 14);
  root.add([dim, panel]);
  const right = total - items.length;
  const f = { fontFamily: "Inter, sans-serif" };
  const title = scene.add.text(cx, y0 + 16, items.length ? `REVIEW · ${items.length} TO LEARN FROM` : "PERFECT RUN", { ...f, fontSize: `${Math.round(20 * s)}px`, fontStyle: "900", color: "#ffd23d" }).setOrigin(0.5, 0).setResolution(2);
  const sub = scene.add.text(cx, y0 + 16 + 28 * s, `${right} of ${total} right the first time.${items.length ? " Here is the working for the rest." : ""}`, { ...f, fontSize: `${Math.round(13 * s)}px`, fontStyle: "700", color: "#9fb4d8" }).setOrigin(0.5, 0).setResolution(2);
  root.add([title, sub]);

  const listTop = y0 + 16 + 56 * s;
  const listBottom = y0 + h - 56 * s;
  const cardH = 92 * s;
  const per = Math.max(1, Math.floor((listBottom - listTop) / (cardH + 8 * s)));
  const pages = Math.max(1, Math.ceil(items.length / per));
  let page = 0;
  const cards = scene.add.container(0, 0);
  root.add(cards);

  const draw = () => {
    cards.removeAll(true);
    items.slice(page * per, page * per + per).forEach((it, i) => {
      const y = listTop + i * (cardH + 8 * s);
      const g = scene.add.graphics();
      g.fillStyle(0x0e1528, 1).fillRoundedRect(cx - w / 2 + 16, y, w - 32, cardH, 10).lineStyle(1.5, 0x2a3650, 1).strokeRoundedRect(cx - w / 2 + 16, y, w - 32, cardH, 10);
      const x = cx - w / 2 + 30;
      const t1 = scene.add.text(x, y + 8 * s, `${page * per + i + 1}. ${it.title}`, { ...f, fontSize: `${Math.round(14 * s)}px`, fontStyle: "900", color: "#ffffff", wordWrap: { width: w - 60 } }).setResolution(2);
      const t2 = scene.add.text(x, y + 30 * s, `You: ${it.yours}`, { ...f, fontSize: `${Math.round(12 * s)}px`, fontStyle: "800", color: "#ff8fb1", wordWrap: { width: (w - 60) / 2 - 8 } }).setResolution(2);
      const t3 = scene.add.text(cx + 4, y + 30 * s, `Right: ${it.right}`, { ...f, fontSize: `${Math.round(12 * s)}px`, fontStyle: "800", color: "#7dffb0", wordWrap: { width: (w - 60) / 2 - 8 } }).setResolution(2);
      const t4 = scene.add.text(x, y + 52 * s, it.why, { ...f, fontSize: `${Math.round(12 * s)}px`, fontStyle: "600", color: "#cfe0ff", wordWrap: { width: w - 60 }, maxLines: 3 }).setResolution(2);
      cards.add([g, t1, t2, t3, t4]);
    });
    pageText.setText(pages > 1 ? `${page + 1} / ${pages}` : "");
    prev.setAlpha(page > 0 ? 1 : 0.3);
    next.setText(page < pages - 1 ? "  Next ▶  " : "  Finish ✓  ");
  };

  const btn = (x: number, label: string, color: string, onClick: () => void) => {
    const b = scene.add.text(x, y0 + h - 28 * s, label, { ...f, fontSize: `${Math.round(15 * s)}px`, fontStyle: "900", color: "#04060c", backgroundColor: color, padding: { x: 8, y: 6 } })
      .setOrigin(0.5).setResolution(2).setInteractive({ useHandCursor: true });
    b.on("pointerdown", onClick);
    root.add(b);
    return b;
  };
  const go = (d: number) => {
    page = Phaser.Math.Clamp(page + d, 0, pages - 1);
    draw();
  };
  let done = false;
  const advance = () => {
    if (done) return;
    if (page < pages - 1) go(1);
    else finish();
  };
  const prev = btn(cx - 140 * s, "  ◀ Back  ", "#8fa7c4", () => go(-1));
  const next = btn(cx + 140 * s, "  Next ▶  ", "#ffd23d", advance);
  const pageText = scene.add.text(cx, y0 + h - 28 * s, "", { ...f, fontSize: `${Math.round(12 * s)}px`, fontStyle: "800", color: "#8fa7c4" }).setOrigin(0.5).setResolution(2);
  root.add(pageText);

  const kb = scene.input.keyboard;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") go(-1);
    else if (e.key === "ArrowRight") go(1);
    else if (e.key === "Enter" || e.key === " " || e.key === "e" || e.key === "E") advance();
  };
  /* Ignore the key that ended the game. */
  scene.time.delayedCall(400, () => kb?.on("keydown", onKey));
  const poll = () => {
    if (bridge.consumeInteract()) advance();
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, poll);

  function finish() {
    done = true;
    kb?.off("keydown", onKey);
    scene.events.off(Phaser.Scenes.Events.UPDATE, poll);
    scene.tweens.add({ targets: root, alpha: 0, duration: 200, onComplete: () => root.destroy() });
    onDone();
  }

  root.setAlpha(0);
  scene.tweens.add({ targets: root, alpha: 1, duration: 250 });
  draw();
}
