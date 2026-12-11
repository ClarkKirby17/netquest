"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { auth } from "@/auth";
import { db, notifications } from "@/db";
import { notify, unnotify, unreadCount, visible } from "@/lib/notify";

async function me() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  return Number(session.user.id);
}

/* ─────────────────────────── the bell ───────────────────────────
   The header bell polls bellFeed() every 30 s (and when the tab comes
   back into focus). No sockets: a server action is enough here. */

export type BellItem = {
  id: number;
  title: string;
  body: string;
  link: string | null;
  kind: string;
  isRead: boolean;
  at: string;
  count: number;
};

export async function bellFeed(): Promise<{ unread: number; items: BellItem[] }> {
  const session = await auth();
  if (!session?.user) return { unread: 0, items: [] };
  const userId = Number(session.user.id);
  if (session.user.role === "admin") await checkSetup(userId);

  const rows = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.userId, userId), visible()))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(8);
  return {
    unread: await unreadCount(userId),
    items: rows.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      link: r.link,
      kind: r.kind,
      isRead: r.isRead,
      at: r.createdAt.toISOString(),
      count: r.groupCount,
    })),
  };
}

/** Clicked in the bell: mark it read; the bell then goes to its link. */
export async function bellOpen(id: number) {
  const userId = await me();
  if (!Number.isInteger(id)) return { link: null };
  const [n] = await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
    .returning({ link: notifications.link });
  refresh();
  const link = n?.link ?? "";
  return { link: link.startsWith("/") && !link.startsWith("//") ? link : null };
}

export async function bellMarkAll() {
  await markAllRead();
}

/* Admins: a published module with no published game blocks every
   student at that module. Warn once per module; the warning goes away
   by itself when the module gets a game (or is hidden). */
async function checkSetup(adminId: number) {
  try {
    const rows = Array.from(
      await db.execute<{ id: number; module_number: number; title: string; has_game: boolean }>(sql`
        SELECT m.id, m.module_number, m.title,
               EXISTS (SELECT 1 FROM game_assessments g
                       WHERE g.module_id = m.id AND g.kind = 'module' AND g.status = 'published') AS has_game
        FROM modules m
        WHERE m.is_published = true
      `)
    ) as { id: number; module_number: number; title: string; has_game: boolean }[];
    for (const m of rows) {
      const key = `setup:no-game:${m.id}`;
      if (m.has_game) continue;
      await notify([adminId], {
        kind: "setup",
        key,
        title: `Module ${m.module_number} has no game`,
        body: `"${m.title}" is published but has no published module game, so students can't finish it or unlock the next module.`,
        link: "/admin/game-assessments",
      });
    }
    /* Fixed (or hidden) modules: drop their old warning. */
    const fine = rows.filter((m) => m.has_game).map((m) => `setup:no-game:${m.id}`);
    const stale = await db
      .select({ key: notifications.dedupeKey })
      .from(notifications)
      .where(and(eq(notifications.userId, adminId), sql`${notifications.dedupeKey} LIKE 'setup:no-game:%'`));
    const published = new Set(rows.map((m) => `setup:no-game:${m.id}`));
    for (const s of stale) {
      if (s.key && (fine.includes(s.key) || !published.has(s.key))) await unnotify(s.key, [adminId]);
    }
  } catch (e) {
    console.error("checkSetup", e);
  }
}

const refresh = () => revalidatePath("/", "layout"); // the bell's count lives in every layout

/** Open one: mark it read, then go where it points (only inside this site). */
export async function openNotification(formData: FormData) {
  const userId = await me();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  const [n] = await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
    .returning({ link: notifications.link });
  refresh();
  const link = n?.link ?? "";
  if (link.startsWith("/") && !link.startsWith("//")) redirect(link);
}

export async function markRead(formData: FormData) {
  const userId = await me();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.id, id), eq(notifications.userId, userId)));
  refresh();
}

export async function markAllRead() {
  const userId = await me();
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)));
  refresh();
}

/** Clear out what's been read. Unread ones are never deleted from here,
    nor setup warnings that still apply (they'd only come straight back). */
export async function clearRead() {
  const userId = await me();
  await db
    .delete(notifications)
    .where(and(eq(notifications.userId, userId), eq(notifications.isRead, true), ne(notifications.kind, "setup")));
  refresh();
}
