import { and, count, eq, inArray, lte, sql } from "drizzle-orm";
import { db, notifications, studentProfiles, users } from "@/db";

/* ══════════════════════════════════════════════════════════════
   NOTIFICATIONS (the bell)

   Everything that writes a notice goes through here, so the rules live
   in one place:
   - A notice with a `key` is written once per person. A repeated request
     (double submit, retry, two tabs) hits the unique index and is dropped.
   - A grouped notice ("3 students used all attempts today") updates one
     row per person per key instead of adding one row per event.
   - A notice can be written ahead with a future `at`; it stays hidden
     until then (a retry that opens after a cooldown).
   - Notifying must never break the action that triggered it, so every
     helper catches and logs its own errors.
   ══════════════════════════════════════════════════════════════ */

export type NoticeKind =
  | "general"
  | "registration"
  | "enrollment"
  | "stuck"
  | "final-passed"
  | "certificate"
  | "flag"
  | "speed"
  | "record-beaten"
  | "retry"
  | "content"
  | "unlocked"
  | "setup";

export type Notice = {
  title: string;
  body?: string;
  link?: string | null;
  kind?: NoticeKind;
  /* Once per person per key. */
  key?: string;
  /* The student it's about. */
  subjectUserId?: number | null;
  /* Show it from this time on (default: now). */
  at?: Date;
};

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

function row(userId: number, n: Notice) {
  return {
    userId,
    title: clip(n.title, 160),
    body: n.body ?? "",
    link: n.link ?? null,
    kind: n.kind ?? "general",
    dedupeKey: n.key ? clip(n.key, 160) : null,
    subjectUserId: n.subjectUserId ?? null,
    ...(n.at ? { createdAt: n.at } : {}),
  };
}

/** Send one notice to each of these people. Returns how many were new. */
export async function notify(userIds: number[], n: Notice): Promise<number> {
  const ids = [...new Set(userIds.filter((id) => Number.isInteger(id) && id > 0))];
  if (ids.length === 0) return 0;
  try {
    let added = 0;
    /* Batches keep one statement small for a whole-school broadcast. */
    for (let i = 0; i < ids.length; i += 500) {
      const res = await db
        .insert(notifications)
        .values(ids.slice(i, i + 500).map((id) => row(id, n)))
        .onConflictDoNothing({ target: [notifications.userId, notifications.dedupeKey] })
        .returning({ id: notifications.id });
      added += res.length;
    }
    return added;
  } catch (e) {
    console.error("notify", n.kind, e);
    return 0;
  }
}

/**
 * One row per person per key that counts events: the first event writes
 * `single`; each later one bumps the count, rewrites the text with
 * `many(count)`, and marks it unread again.
 */
export async function notifyGrouped(
  userId: number | null | undefined,
  key: string,
  single: Notice,
  many: (count: number) => { title: string; body?: string; link?: string | null }
) {
  if (!userId) return;
  try {
    const existing = await db.query.notifications.findFirst({
      where: and(eq(notifications.userId, userId), eq(notifications.dedupeKey, key)),
    });
    if (!existing) {
      const added = await notify([userId], { ...single, key });
      if (added) return;
    }
    /* Already there (or written a moment ago by another request). */
    const current = existing ?? (await db.query.notifications.findFirst({
      where: and(eq(notifications.userId, userId), eq(notifications.dedupeKey, key)),
    }));
    if (!current) return;
    const next = current.groupCount + 1;
    const text = many(next);
    await db
      .update(notifications)
      .set({
        groupCount: sql`${notifications.groupCount} + 1`,
        title: clip(text.title, 160),
        body: text.body ?? "",
        link: text.link ?? null,
        subjectUserId: null,
        isRead: false,
        createdAt: new Date(),
      })
      .where(eq(notifications.id, current.id));
  } catch (e) {
    console.error("notifyGrouped", key, e);
  }
}

/** Remove a notice that no longer applies (a fixed setup warning). */
export async function unnotify(key: string, userIds?: number[]) {
  try {
    await db
      .delete(notifications)
      .where(
        userIds?.length
          ? and(eq(notifications.dedupeKey, key), inArray(notifications.userId, userIds))
          : eq(notifications.dedupeKey, key)
      );
  } catch (e) {
    console.error("unnotify", key, e);
  }
}

/* ─────────────────────────── who gets it ─────────────────────────── */

/** The instructor a student is assigned to (null = none). */
export async function instructorOf(studentId: number) {
  const p = await db.query.studentProfiles.findFirst({
    columns: { instructorId: true },
    where: eq(studentProfiles.userId, studentId),
  });
  return p?.instructorId ?? null;
}

/** Active admins (they approve instructors and run the curriculum). */
export async function adminIds() {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, "admin"), eq(users.status, "active")));
  return rows.map((r) => r.id);
}

/** Every active student. */
export async function studentIds() {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, "student"), eq(users.status, "active")));
  return rows.map((r) => r.id);
}

export async function nameOf(userId: number) {
  const u = await db.query.users.findFirst({ columns: { fullName: true }, where: eq(users.id, userId) });
  return u?.fullName ?? "A student";
}

/* ─────────────────────────── reading ─────────────────────────── */

/** Notices that have reached their time (hides ones written ahead).
    Compared with the app's clock, the same way the time was written. */
export const visible = () => lte(notifications.createdAt, new Date());

export async function unreadCount(userId: number) {
  const [r] = await db
    .select({ n: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false), visible()));
  return Number(r?.n ?? 0);
}

/** "2026-12-12" in Manila time, for once-a-day group keys. */
export function dayKey(d = new Date()) {
  return new Date(d.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
}
