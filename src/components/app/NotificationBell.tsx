"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  AlertTriangle, Award, Bell, BookOpen, CheckCheck, Clock, Flag, Gamepad2, GraduationCap,
  Sparkles, Timer, Trophy, UserCheck, UserPlus, Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { bellFeed, bellMarkAll, bellOpen, type BellItem } from "@/app/(app)/account/notifications/actions";
import { cn } from "@/lib/utils";

const POLL_MS = 30_000;

/* Icon and tint per kind; older notices (kind "general") fall back to their text. */
const KINDS: Record<string, { icon: LucideIcon; tone: string }> = {
  registration: { icon: UserPlus, tone: "text-[var(--color-signal)] bg-[var(--color-signal-soft)]" },
  enrollment: { icon: Users, tone: "text-[var(--color-signal)] bg-[var(--color-signal-soft)]" },
  stuck: { icon: AlertTriangle, tone: "text-[var(--color-warn)] bg-[rgba(255,184,77,.12)]" },
  "final-passed": { icon: GraduationCap, tone: "text-[var(--color-signal)] bg-[var(--color-signal-soft)]" },
  certificate: { icon: Award, tone: "text-[var(--color-warn)] bg-[rgba(255,184,77,.12)]" },
  flag: { icon: Flag, tone: "text-[var(--color-alert)] bg-[rgba(255,93,115,.12)]" },
  speed: { icon: Timer, tone: "text-[var(--color-wire)] bg-[var(--color-wire-soft)]" },
  "record-beaten": { icon: Trophy, tone: "text-[var(--color-wire)] bg-[var(--color-wire-soft)]" },
  retry: { icon: Clock, tone: "text-[var(--color-wire)] bg-[var(--color-wire-soft)]" },
  content: { icon: Sparkles, tone: "text-[var(--color-signal)] bg-[var(--color-signal-soft)]" },
  unlocked: { icon: GraduationCap, tone: "text-[var(--color-warn)] bg-[rgba(255,184,77,.12)]" },
  setup: { icon: AlertTriangle, tone: "text-[var(--color-warn)] bg-[rgba(255,184,77,.12)]" },
};

function look(n: BellItem) {
  if (KINDS[n.kind]) return KINDS[n.kind];
  const t = n.title.toLowerCase();
  const l = n.link ?? "";
  if (t.includes("badge")) return { icon: Award, tone: KINDS.certificate.tone };
  if (t.includes("level")) return { icon: Sparkles, tone: KINDS.certificate.tone };
  if (t.includes("module complete")) return { icon: GraduationCap, tone: KINDS.content.tone };
  if (l.includes("leaderboard")) return { icon: Trophy, tone: KINDS.speed.tone };
  if (l.includes("approvals") || t.includes("approved")) return { icon: UserCheck, tone: KINDS.content.tone };
  if (l.includes("arcade") || l.includes("/games")) return { icon: Gamepad2, tone: KINDS.speed.tone };
  if (l.includes("modules")) return { icon: BookOpen, tone: KINDS.content.tone };
  return { icon: Bell, tone: "text-[var(--color-muted)] bg-[rgba(255,255,255,.05)]" };
}

function when(iso: string, now: number) {
  const d = new Date(iso);
  const s = Math.max(0, Math.round((now - d.getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return d.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export default function NotificationBell({ initialUnread = 0 }: { initialUnread?: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState<BellItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [busy, startBusy] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const feed = await bellFeed();
      setUnread(feed.unread);
      setItems(feed.items);
      setFailed(false);
      setNow(Date.now());
    } catch {
      setFailed(true);
    }
  }, []);

  /* The count the server rendered wins when the page re-renders. */
  useEffect(() => setUnread(initialUnread), [initialUnread]);

  /* Poll while the tab is visible; refresh as soon as it comes back. */
  useEffect(() => {
    void load();
    const tick = () => {
      if (document.visibilityState === "visible") void load();
    };
    const id = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [load]);

  /* Close on outside click and on Escape. */
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    setOpen((v) => !v);
    if (!open) void load();
  }

  function openItem(n: BellItem) {
    startBusy(async () => {
      if (!n.isRead) {
        setItems((list) => list?.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)) ?? null);
        setUnread((u) => Math.max(0, u - 1));
      }
      const { link } = await bellOpen(n.id);
      setOpen(false);
      if (link) router.push(link);
    });
  }

  function markAll() {
    startBusy(async () => {
      setItems((list) => list?.map((x) => ({ ...x, isRead: true })) ?? null);
      setUnread(0);
      await bellMarkAll();
    });
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        className={cn(
          "relative flex h-9 w-9 items-center justify-center rounded-full text-[var(--color-muted)] transition-colors hover:text-[var(--color-signal)]",
          open && "bg-[rgba(255,255,255,.06)] text-[var(--color-signal)]"
        )}
      >
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--color-alert)] px-1 font-[family-name:var(--font-mono-src)] text-[.6rem] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-[min(380px,calc(100vw-24px))] overflow-hidden rounded-[12px] border border-[var(--color-line)] bg-[var(--color-raised)] shadow-2xl"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[var(--color-line)] px-4 py-3">
            <div>
              <div className="text-sm font-semibold">Notifications</div>
              <div className="text-xs text-[var(--color-muted)]">{unread ? `${unread} unread` : "You're all caught up"}</div>
            </div>
            <button
              onClick={markAll}
              disabled={busy || unread === 0}
              className="flex items-center gap-1.5 rounded-[8px] px-2 py-1 text-xs text-[var(--color-signal)] transition-colors hover:bg-[var(--color-signal-soft)] disabled:cursor-default disabled:text-[var(--color-muted)] disabled:hover:bg-transparent"
            >
              <CheckCheck size={14} /> Mark all as read
            </button>
          </div>

          <div className="max-h-[min(440px,65vh)] overflow-y-auto">
            {items === null ? (
              <p className="px-4 py-6 text-center text-sm text-[var(--color-muted)]">{failed ? "Couldn't load notifications. Try again in a moment." : "Loading…"}</p>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <Bell size={22} className="mx-auto mb-2 text-[var(--color-muted)]" />
                <p className="text-sm text-[var(--color-muted)]">No notifications yet.</p>
              </div>
            ) : (
              <ul>
                {items.map((n) => {
                  const { icon: Icon, tone } = look(n);
                  return (
                    <li key={n.id} className="border-b border-[var(--color-line)] last:border-b-0">
                      <button
                        onClick={() => openItem(n)}
                        className={cn(
                          "flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-[rgba(255,255,255,.04)]",
                          !n.isRead && "bg-[rgba(0,245,160,.04)]"
                        )}
                      >
                        <span className={cn("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full", tone)}>
                          <Icon size={15} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={cn("block text-sm leading-snug", !n.isRead ? "font-semibold" : "text-[var(--color-muted)]")}>
                            {n.title}
                          </span>
                          {n.body && <span className="mt-0.5 line-clamp-2 block text-xs text-[var(--color-muted)]">{n.body}</span>}
                          <span className="mt-1 block text-[.7rem] text-[var(--color-muted)]">
                            <time dateTime={n.at} title={new Date(n.at).toLocaleString()}>{when(n.at, now)}</time>
                          </span>
                        </span>
                        {!n.isRead && <span aria-label="unread" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[var(--color-alert)]" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <Link
            href="/account/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-[var(--color-line)] px-4 py-2.5 text-center text-xs text-[var(--color-signal)] transition-colors hover:bg-[var(--color-signal-soft)]"
          >
            See all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
