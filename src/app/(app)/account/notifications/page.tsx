import Link from "next/link";
import { redirect } from "next/navigation";
import { and, count, desc, eq } from "drizzle-orm";
import {
  Award, Bell, BellOff, BookOpen, CheckCheck, Gamepad2, GraduationCap, Sparkles, Trash2, Trophy, UserCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { auth } from "@/auth";
import { db, notifications } from "@/db";
import { PageHead } from "@/components/ui";
import SubmitButton from "@/components/ui/SubmitButton";
import { cn } from "@/lib/utils";
import { clearRead, markAllRead, markRead, openNotification } from "./actions";
import { visible } from "@/lib/notify";

/* What a notification is about, from where it points (or its title). */
function kindOf(n: { title: string; link: string | null }): { icon: LucideIcon; tone: string } {
  const l = n.link ?? "";
  const t = n.title.toLowerCase();
  if (t.includes("level")) return { icon: Sparkles, tone: "text-[var(--color-warn)] bg-[rgba(255,184,77,.12)]" };
  if (t.includes("badge") || l.includes("achievements")) return { icon: Award, tone: "text-[var(--color-warn)] bg-[rgba(255,184,77,.12)]" };
  if (t.includes("module complete")) return { icon: GraduationCap, tone: "text-[var(--color-signal)] bg-[var(--color-signal-soft)]" };
  if (l.includes("leaderboard") || t.includes("leaderboard")) return { icon: Trophy, tone: "text-[var(--color-wire)] bg-[var(--color-wire-soft)]" };
  if (l.includes("/games") || l.includes("arcade") || t.includes("game")) return { icon: Gamepad2, tone: "text-[var(--color-wire)] bg-[var(--color-wire-soft)]" };
  if (l.includes("approvals") || t.includes("approved")) return { icon: UserCheck, tone: "text-[var(--color-signal)] bg-[var(--color-signal-soft)]" };
  if (l.includes("modules") || l.includes("lessons")) return { icon: BookOpen, tone: "text-[var(--color-signal)] bg-[var(--color-signal-soft)]" };
  return { icon: Bell, tone: "text-[var(--color-muted)] bg-[rgba(255,255,255,.05)]" };
}

function dayGroup(d: Date, now: Date) {
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(now) - start(d)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "This week";
  return "Earlier";
}

function ago(d: Date, now: Date) {
  const s = Math.max(0, Math.round((now.getTime() - d.getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const userId = Number(session.user.id);
  const { show } = await searchParams;
  const unreadOnly = show === "unread";

  /* Sequential on purpose (see db/index.ts: the pool is small). */
  const rows = await db
    .select()
    .from(notifications)
    .where(unreadOnly ? and(eq(notifications.userId, userId), eq(notifications.isRead, false), visible()) : and(eq(notifications.userId, userId), visible()))
    .orderBy(desc(notifications.createdAt))
    .limit(100);
  const [{ unread }] = await db.select({ unread: count() }).from(notifications).where(and(eq(notifications.userId, userId), eq(notifications.isRead, false), visible()));
  const [{ total }] = await db.select({ total: count() }).from(notifications).where(and(eq(notifications.userId, userId), visible()));

  const now = new Date();
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const g = dayGroup(r.createdAt, now);
    groups.set(g, [...(groups.get(g) ?? []), r]);
  }
  const readCount = Number(total) - Number(unread);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHead
        title="Notifications"
        sub={Number(unread) > 0 ? `${unread} unread` : "You're all caught up."}
        action={
          <div className="flex flex-wrap gap-2">
            {Number(unread) > 0 && (
              <form action={markAllRead}>
                <SubmitButton className="btn btn-ghost px-3.5 py-2 text-[.85rem]">
                  <CheckCheck size={15} /> Mark all as read
                </SubmitButton>
              </form>
            )}
            {readCount > 0 && (
              <form action={clearRead}>
                <SubmitButton className="btn btn-ghost px-3.5 py-2 text-[.85rem] hover:text-[var(--color-alert)]" title="Delete notifications you've already read">
                  <Trash2 size={15} /> Clear read
                </SubmitButton>
              </form>
            )}
          </div>
        }
      />

      <div className="mb-5 inline-flex rounded-[10px] border border-[var(--color-line)] p-1" role="tablist">
        {[
          ["", "All", Number(total)],
          ["unread", "Unread", Number(unread)],
        ].map(([key, label, n]) => {
          const active = (key === "unread") === unreadOnly;
          return (
            <Link
              key={String(key)}
              href={key ? `/account/notifications?show=${key}` : "/account/notifications"}
              role="tab"
              aria-selected={active}
              className={cn(
                "inline-flex min-h-9 items-center rounded-[7px] px-3.5 text-sm transition-colors",
                active ? "bg-[var(--color-raised)] text-[var(--color-text)]" : "text-[var(--color-muted)] hover:text-[var(--color-text)]"
              )}
            >
              {label} <span className="ml-1 text-[var(--color-faint)]">{n}</span>
            </Link>
          );
        })}
      </div>

      {rows.length === 0 ? (
        <div className="nq-card flex flex-col items-center px-6 py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[rgba(255,255,255,.04)] text-[var(--color-muted)]">
            <BellOff size={22} />
          </span>
          <p className="mt-4 font-semibold">{unreadOnly ? "Nothing unread" : "No notifications yet"}</p>
          <p className="mt-1 max-w-sm text-sm text-[var(--color-muted)]">
            {unreadOnly
              ? "Everything here has been read."
              : "Badges, level-ups, finished modules and messages from your professor will show up here."}
          </p>
        </div>
      ) : (
        <div className="space-y-7">
          {[...groups].map(([group, items]) => (
            <section key={group}>
              <h2 className="mb-2.5 text-sm font-semibold text-[var(--color-muted)]">{group}</h2>
              <ul className="nq-card divide-y divide-[var(--color-line)] overflow-hidden">
                {items.map((n) => {
                  const { icon: Icon, tone } = kindOf(n);
                  const goes = Boolean(n.link && n.link.startsWith("/") && !n.link.startsWith("//"));
                  return (
                    <li key={n.id} className={cn("group relative flex gap-4 px-5 py-4", !n.isRead && "bg-[rgba(0,245,160,.035)]")}>
                      {!n.isRead && (
                        <span className="absolute left-0 top-0 h-full w-[3px] bg-[var(--color-signal)]" aria-hidden />
                      )}
                      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", tone)}>
                        <Icon size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <p className={cn("leading-snug", n.isRead ? "text-[var(--color-muted)]" : "font-semibold")}>
                            {n.title}
                            {!n.isRead && <span className="sr-only"> (unread)</span>}
                          </p>
                          <time className="shrink-0 text-xs text-[var(--color-faint)]" dateTime={n.createdAt.toISOString()}>
                            {ago(n.createdAt, now)}
                          </time>
                        </div>
                        {n.body && <p className="mt-1 text-sm text-[var(--color-muted)]">{n.body}</p>}
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {goes && (
                            <form action={openNotification}>
                              <input type="hidden" name="id" value={n.id} />
                              <SubmitButton className="btn btn-ghost px-3 py-1 text-[.8rem]">Open</SubmitButton>
                            </form>
                          )}
                          {!n.isRead && (
                            <form action={markRead}>
                              <input type="hidden" name="id" value={n.id} />
                              <SubmitButton className="px-2 py-1 text-[.8rem] text-[var(--color-muted)] hover:text-[var(--color-signal)]">
                                Mark as read
                              </SubmitButton>
                            </form>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {Number(total) > rows.length && !unreadOnly && (
            <p className="text-center text-xs text-[var(--color-faint)]">Showing the latest {rows.length}.</p>
          )}
        </div>
      )}
    </div>
  );
}
