"use client";

import Link from "next/link";
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, PartyPopper, Loader2, Lock } from "lucide-react";
import { markPageRead } from "../../actions";
import { Card, Progress } from "@/components/ui";
import GameAssessmentCard, { type ModuleGameCard } from "@/components/game-assessments/GameAssessmentCard";
import QuickMissionTransition from "@/components/lessons/QuickMissionTransition";
import LessonCheckCard from "@/components/lessons/LessonCheckCard";
import type { ReaderCheck } from "@/lib/lesson-checks/reader";

/* Game statuses where finishing the module's last lesson launches the Quick Mission. */
const MISSION_READY: ModuleGameCard["status"][] = ["not_started", "available", "in_progress"];

/* One page at a time. A sentinel at the bottom of the page marks it
   read when it becomes visible (and the reader has spent a minimum time
   on it) — the server still decides whether the advance is legal. */
export default function Reader({
  lessonId,
  moduleId,
  moduleNumber,
  moduleTitle,
  title,
  pages,
  startPage,
  completed,
  nextLessonId,
  position,
  game,
  checks,
  checkKeysByPage,
}: {
  lessonId: number;
  moduleId: number;
  moduleNumber: number;
  moduleTitle: string;
  title: string;
  pages: string[];
  startPage: number;
  completed: boolean;
  nextLessonId: number | null;
  position: { index: number; total: number };
  /* The module's published game assessment, passed only on the module's last lesson. */
  game: ModuleGameCard | null;
  /* Mini quizzes, without answers, and which page each one is on. */
  checks: Record<string, ReaderCheck>;
  checkKeysByPage: string[][];
}) {
  const [page, setPage] = useState(startPage);
  const [furthest, setFurthest] = useState(startPage);
  const [readable, setReadable] = useState(false);
  const [done, setDone] = useState(completed);
  const [moduleDone, setModuleDone] = useState(false);
  const [, startTransition] = useTransition();
  const [saveError, setSaveError] = useState<string | null>(null);
  /* Pages already sent to the server, so repeated triggers cannot
     fire the same save more than once. */
  const savedPages = useRef<Set<number>>(new Set());
  const [navigating, startNavigation] = useTransition();
  const router = useRouter();
  const sentinel = useRef<HTMLDivElement>(null);
  const [gameCard, setGameCard] = useState<ModuleGameCard | null>(game);
  const gameRef = useRef(gameCard);
  gameRef.current = gameCard;
  const [quickMission, setQuickMission] = useState(false);
  /* Once per visit, however many scroll events or retries happen. */
  const missionFired = useRef(false);
  const topRef = useRef<HTMLDivElement>(null);

  /* Mini quizzes. The server only records a page as read once every
     quiz on it is answered correctly (for pages not reached before). */
  const [passedKeys, setPassedKeys] = useState<Set<string>>(
    () => new Set(Object.values(checks).filter((c) => c.passed).map((c) => c.key))
  );
  const articleRef = useRef<HTMLElement>(null);
  const [slots, setSlots] = useState<{ key: string; el: HTMLElement }[]>([]);
  const onCheckPassed = useCallback((key: string) => {
    setPassedKeys((prev) => new Set(prev).add(key));
  }, []);

  const isLast = page >= pages.length - 1;
  const pageChecks = checkKeysByPage[page] ?? [];
  const needsChecks =
    !done && page >= furthest && pageChecks.some((k) => !passedKeys.has(k));

  /* Find this page's quiz slots once its HTML is in the DOM. */
  useLayoutEffect(() => {
    const root = articleRef.current;
    if (!root) {
      setSlots([]);
      return;
    }
    setSlots(
      Array.from(root.querySelectorAll<HTMLElement>("[data-check-slot]")).map((el: HTMLElement) => ({
        key: el.dataset.checkSlot ?? "",
        el,
      }))
    );
  }, [page]);
  /* Pages *finished*, not the page you're standing on. */
  const percent = done
    ? 100
    : Math.round((Math.max(page, furthest) / pages.length) * 100);

  /* Reset the gate on every page turn. Scrolls the reader's own top into
     view, which works whether the window or an inner container scrolls. */
  useEffect(() => {
    setReadable(false);
    setSaveError(null);
    topRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
  }, [page]);

  /* The page counts as read when its bottom sentinel is actually visible.
     IntersectionObserver works with any scroll container. If the whole
     page is already visible on load (short content), require a few
     seconds on the page so it can't be completed instantly. */
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;

    const MIN_DWELL_MS = 4000;
    const shownAt = Date.now();
    let timer: number | undefined;

    const io = new IntersectionObserver(
      ([entry]) => {
        window.clearTimeout(timer);
        if (entry.isIntersecting) {
          const wait = Math.max(0, MIN_DWELL_MS - (Date.now() - shownAt));
          timer = window.setTimeout(() => setReadable(true), wait);
        }
      },
      { rootMargin: "0px 0px -40px 0px" }
    );

    io.observe(el);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
    };
  }, [page, lessonId]);

  /* Record the page once it counts as read. */
  const savePage = useCallback(() => {
    if (savedPages.current.has(page)) return;
    savedPages.current.add(page);
    setSaveError(null);

    startTransition(async () => {
      try {
        const res = await markPageRead(lessonId, page);
        if (!res.ok) {
          savedPages.current.delete(page);
          setSaveError("Couldn't save your progress. Tap retry.");
          return;
        }
        setFurthest((f) => Math.max(f, page));
        if (res.lessonCompleted) setDone(true);
        if (res.moduleCompleted) setModuleDone(true);

        /* Finishing the module's LAST lesson unlocks the module's game, and
           (if it can be played now) starts the Quick Mission countdown.
           Lessons unlock in order, so the last one done = all of them done. */
        const g = gameRef.current;
        if (res.justCompleted && g && !nextLessonId) {
          const status: ModuleGameCard["status"] =
            g.status === "locked" ? (g.attemptsUsed > 0 ? "available" : "not_started") : g.status;
          setGameCard({ ...g, unlocked: true, status });
          let missionOn = true;
          try {
            missionOn = localStorage.getItem("nq:quick-mission") !== "0"; // Settings → Preferences
          } catch {
            /* storage unavailable: keep the default */
          }
          if (missionOn && MISSION_READY.includes(status) && !missionFired.current) {
            missionFired.current = true;
            setQuickMission(true);
          }
        }
      } catch {
        savedPages.current.delete(page);
        setSaveError("Couldn't reach the server. Tap retry.");
      }
    });
  }, [lessonId, page, nextLessonId]);

  useEffect(() => {
    if (readable && !needsChecks) savePage();
  }, [readable, needsChecks, savePage]);

  const canAdvance = (readable && !needsChecks) || page < furthest;

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href={`/student/modules/${moduleId}`}
        className="mb-5 inline-flex items-center gap-1.5 text-sm text-[var(--color-muted)] transition-colors hover:text-[var(--color-signal)]"
      >
        <ArrowLeft size={14} /> Module {moduleNumber} · {moduleTitle}
      </Link>

      <div className="mb-6">
        <div className="flex items-center gap-2">
          <span className="font-[family-name:var(--font-mono-src)] text-[.68rem] uppercase tracking-[.14em] text-[var(--color-muted)]">
            lesson {position.index} of {position.total}
          </span>
        </div>
        <h1 className="mt-2 font-[family-name:var(--font-display-src)] text-3xl font-bold tracking-tight">
          {title}
        </h1>
      </div>

      {/* page progress */}
      <div className="sticky top-16 z-20 -mx-1 mb-6 bg-[var(--color-void)]/85 px-1 py-3 backdrop-blur-sm">
        <Progress value={percent} label={`Page ${page + 1} of ${pages.length}`} />
      </div>

      <div ref={topRef} className="scroll-mt-20" />
      <Card key={page} className="nq-fade-in px-6 py-7 sm:px-9">
        <LessonHtml html={pages[page]} articleRef={articleRef} />
        {slots.map(({ key, el }) =>
          checks[key]
            ? createPortal(
                <LessonCheckCard
                  lessonId={lessonId}
                  check={{ ...checks[key], passed: passedKeys.has(key) || checks[key].passed }}
                  onPassed={onCheckPassed}
                />,
                el,
                key
              )
            : null
        )}
        <div ref={sentinel} aria-hidden className="h-px" />
      </Card>

      {/* the module's game assessment, at the end of its last lesson */}
      {isLast && gameCard && (
        <div className="nq-lesson-end mt-5">
          <GameAssessmentCard game={gameCard} />
        </div>
      )}

      {quickMission && gameCard && (
        <QuickMissionTransition
          href={gameCard.href}
          gameName={gameCard.gameName}
          onCancel={() => setQuickMission(false)}
        />
      )}

      {/* celebrations */}
      {moduleDone && (
        <div className="mt-5 flex items-start gap-3 rounded-[12px] border border-[rgba(0,245,160,.3)] bg-[var(--color-signal-soft)] px-5 py-4">
          <PartyPopper size={20} className="mt-0.5 shrink-0 text-[var(--color-signal)]" />
          <div>
            <p className="font-semibold text-[var(--color-signal)]">Module complete!</p>
            <p className="mt-0.5 text-sm text-[var(--color-muted)]">
              The next module just unlocked.{" "}
              <Link href="/student/modules" className="text-[var(--color-signal)] underline">
                Go see it
              </Link>
              .
            </p>
          </div>
        </div>
      )}

      {saveError && (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-[12px] border border-[rgba(255,184,77,.35)] bg-[rgba(255,184,77,.08)] px-5 py-3.5">
          <span className="flex-1 text-sm text-[var(--color-warn)]">{saveError}</span>
          <button onClick={savePage} className="btn btn-ghost px-3 py-1.5 text-[.82rem]">
            Retry
          </button>
        </div>
      )}

      {needsChecks && (
        <p className="mt-5 flex items-center gap-2 text-sm text-[var(--color-muted)]">
          <Lock size={14} className="text-[var(--color-warn)]" />
          {pageChecks.length > 1
            ? "Answer the quick checks on this page correctly to continue."
            : "Answer the quick check on this page correctly to continue."}
        </p>
      )}

      {/* navigation */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          onClick={() => setPage((p) => Math.max(0, p - 1))}
          disabled={page === 0}
          className="btn btn-ghost disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ArrowLeft size={16} /> Previous
        </button>

        {!isLast ? (
          <button
            onClick={() => setPage((p) => Math.min(pages.length - 1, p + 1))}
            disabled={!canAdvance}
            title={
              !canAdvance
                ? needsChecks
                  ? "Answer the quick check first"
                  : "Read to the bottom of the page first"
                : undefined
            }
            className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next page <ArrowRight size={16} />
          </button>
        ) : done ? (
          <button
            onClick={() =>
              startNavigation(() =>
                router.push(
                  nextLessonId
                    ? `/student/lessons/${nextLessonId}`
                    : `/student/modules/${moduleId}`
                )
              )
            }
            disabled={navigating}
            className="btn btn-primary disabled:opacity-70"
          >
            {navigating ? (
              <>
                <Loader2 size={16} className="animate-spin" /> Loading…
              </>
            ) : nextLessonId ? (
              <>
                Next lesson <ArrowRight size={16} />
              </>
            ) : (
              <>
                <Check size={16} /> Back to module
              </>
            )}
          </button>
        ) : (
          <button
            onClick={() => setReadable(true)}
            disabled={needsChecks}
            className="btn btn-ghost disabled:cursor-not-allowed disabled:opacity-40"
            title={needsChecks ? "Answer the quick check first" : "Marks this page as read"}
          >
            <Check size={16} /> I&apos;ve read this page
          </button>
        )}

        {done && (
          <span className="nq-lesson-end ml-auto inline-flex items-center gap-1.5 text-sm text-[var(--color-signal)]">
            <Check size={15} /> Lesson complete
          </span>
        )}
      </div>
    </div>
  );
}

/* The page's HTML, in a component that only re-renders when the HTML
   itself changes. Without this, the first state update after the page
   loads (e.g. finding the quiz slots) makes React write the HTML again,
   which replaces the slot elements the quizzes are drawn into, so the
   quizzes vanish. */
const LessonHtml = memo(function LessonHtml({
  html,
  articleRef,
}: {
  html: string;
  articleRef: React.RefObject<HTMLElement | null>;
}) {
  return (
    <article ref={articleRef} className="nq-prose leading-relaxed" dangerouslySetInnerHTML={{ __html: html }} />
  );
});
