import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, asc, eq, isNull } from "drizzle-orm";
import { auth } from "@/auth";
import { db, gameAssessments, gameQuestions } from "@/db";
import type { AssessmentGame } from "@/db/schema";
import { GAMES, normalizeSettings, placeQuestions } from "@/lib/game-assessments/games";
import { GameError, loadPlayContext, studentState } from "@/lib/game-assessments/engine";
import { dailyScoringRuns, scoringRunsToday } from "@/lib/game-assessments/arcade";
import { cliScenario, cliVariants, hasLevels, levelOf, variantsOfLevel } from "@/lib/game-assessments/cli";
import { CLI_LEVELS, CLI_TOPOLOGIES, isCliLevel, isCliTopology } from "@/lib/cli-levels";
import { isFinalTask, maxPointsFor } from "@/lib/game-assessments/final";
import { adminHomeFor } from "@/lib/game-assessments/admin-paths";
import { skillGame } from "@/lib/skill";
import GameRunner from "./GameRunner";

type Props = {
  game: AssessmentGame;
  params: Promise<{ assessmentId: string }>;
  /* Net CLI final assessment: the topology (scenario number) or level picked on the Assessment task page. */
  searchParams: Promise<{ preview?: string; autostart?: string; scenario?: string; level?: string; topology?: string }>;
};

/* Shared by the five /games/<game>/[assessmentId] routes. Checks access
   on the server, then hands public data (never answers) to GameRunner. */
export default async function GamePage({ game, params, searchParams }: Props) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const actor = { userId: Number(session.user.id), role: session.user.role };

  const { assessmentId: raw } = await params;
  const sp = await searchParams;
  const id = Number(raw);
  if (!id) notFound();

  const a = await db.query.gameAssessments.findFirst({ where: eq(gameAssessments.id, id) });
  if (!a) notFound();

  const preview = sp.preview === "1";
  const qs = new URLSearchParams();
  if (preview) qs.set("preview", "1");
  if (sp.autostart === "1") qs.set("autostart", "1");
  if (sp.scenario) qs.set("scenario", sp.scenario);
  if (sp.level) qs.set("level", sp.level);
  if (sp.topology) qs.set("topology", sp.topology);
  /* Each game has its own route; send a mismatched URL to the right one. */
  if (a.game !== game) redirect(`/games/${a.game}/${a.id}${qs.toString() ? `?${qs.toString()}` : ""}`);

  const final = isFinalTask(a);
  const exitHref = preview
    ? `${adminHomeFor(a)}/${a.id}?tab=preview`
    : final
      ? "/student/assessment"
      : a.kind === "arcade" || !a.moduleId
        ? "/student/arcade"
        : `/student/modules/${a.moduleId}`;
  const exitLabel = final ? "Back to the final assessment" : a.kind === "arcade" ? "Back to arcade games" : "Back to module";

  try {
    await loadPlayContext(actor, a.id, preview);
  } catch (e) {
    if (e instanceof GameError) return <Blocked message={e.message} href={actor.role === "student" ? exitHref : "/"} />;
    throw e;
  }

  let attemptsUsed = 0;
  if (!preview) {
    const st = await studentState(actor.userId, a);
    attemptsUsed = st.attemptsUsed;
    if (!st.canStart) {
      const msg =
        st.status === "failed"
          ? "You've used every attempt for this assessment."
          : st.retryAt
            ? `You can try again at ${st.retryAt.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" })}.`
            : "This assessment can't be started right now.";
      return <Blocked message={msg} href={exitHref} />;
    }
  }

  /* Arcade: how many of today's point runs are left for this game. */
  let arcade: { pointsPerRun: number; scoringRunsLeft: number; dailyLimit: number } | null = null;
  /* Module games and final tasks: points = the score's percent of this, if passed. */
  const maxPoints = a.kind === "arcade" && !final ? null : await maxPointsFor(a);
  if (a.kind === "arcade" && !final) {
    const dailyLimit = await dailyScoringRuns();
    const used = preview ? 0 : await scoringRunsToday(actor.userId, a.id);
    arcade = { pointsPerRun: a.pointsPerRun, dailyLimit, scoringRunsLeft: Math.max(0, dailyLimit - used) };
  }

  const settings = normalizeSettings(a.game, a.settings);

  /* Net CLI: a terminal with objectives, no questions. */
  if (GAMES[a.game].terminal) {
    /* What the intro shows before a run starts. With scenarios, the run's
       own scenario (picked by the server) replaces this when it starts.
       A levelled game runs the level / topology picked on the Assessment
       task page; without a pick, students are sent there to choose. */
    const variants = await cliVariants(a.id);
    const levelled = hasLevels(a);
    const pickedVariant = Number(sp.scenario);
    const variant = variants.includes(pickedVariant) ? pickedVariant : null;
    const topology = isCliTopology(sp.topology) ? sp.topology : null;
    const level = variant
      ? levelOf(a, variant)
      : isCliLevel(sp.level) && variantsOfLevel(a, sp.level, topology).length
        ? sp.level
        : null;
    if (levelled && !variant && !level && !preview) redirect("/student/assessment");
    const shown = variant ?? (level ? variantsOfLevel(a, level, topology)[0] : variants[0] ?? null);
    const scen = await cliScenario(a, shown);
    const { objectives } = scen;
    if (objectives.length === 0) return <Blocked message="This game has no objectives yet." href={exitHref} />;
    const levelLabel = scen.level ? CLI_LEVELS[scen.level].label : null;
    return (
      <GameRunner
        game={a.game}
        assessmentId={a.id}
        preview={preview}
        autostart={sp.autostart === "1"}
        settings={settings}
        initialSlots={[]}
        freeRestarts={a.freeRestarts}
        endsWhen="all-answered"
        requiredCount={objectives.length}
        exitHref={exitHref}
        terminal={{ objectives, briefing: variant ? scen.briefing : a.instructions, topology: scen.topology }}
        cliChoice={levelled ? { variant, level, topology } : undefined}
        info={{
          title: levelLabel ? `${a.title} · ${levelLabel}` : a.title,
          gameName: GAMES[a.game].name,
          description: levelled
            ? [
                scen.topology ? CLI_TOPOLOGIES[scen.topology].label : null,
                variant ? scen.title : topology ? "a random site" : "a random topology from this level",
              ].filter(Boolean).join(" · ")
            : a.description,
          instructions: variant ? scen.briefing : a.instructions,
          passingScore: a.passingScore,
          questionCount: objectives.length,
          maxAttempts: a.maxAttempts,
          attemptsUsed,
          timeLimitSeconds: scen.timeLimitSeconds,
          requireFullscreen: a.requireFullscreen,
          preview,
          arcade,
          maxPoints: levelled ? (await maxPointsFor(a, shown)) : maxPoints,
          exitLabel,
          terminal: true,
        }}
      />
    );
  }

  /* Skill games (MAC Table Rush…): no questions, the play is graded. */
  const skill = GAMES[a.game].skill;
  const sk = skillGame(a.game);
  if (skill && sk) {
    const rounds = sk.rounds(String(settings.difficulty ?? "easy"));
    return (
      <GameRunner
        game={a.game}
        assessmentId={a.id}
        preview={preview}
        autostart={sp.autostart === "1"}
        settings={settings}
        initialSlots={[]}
        freeRestarts={a.freeRestarts}
        endsWhen="goal"
        requiredCount={rounds}
        exitHref={exitHref}
        skill={skill}
        info={{
          title: a.title,
          gameName: GAMES[a.game].name,
          description: a.description,
          instructions: a.instructions,
          passingScore: a.passingScore,
          questionCount: rounds,
          maxAttempts: a.maxAttempts,
          attemptsUsed,
          timeLimitSeconds: a.timeLimitSeconds,
          requireFullscreen: a.requireFullscreen,
          preview,
          arcade,
          maxPoints,
          exitLabel,
          skill,
        }}
      />
    );
  }

  const questions = await db
    .select({ id: gameQuestions.id, anchor: gameQuestions.anchor })
    .from(gameQuestions)
    .where(and(eq(gameQuestions.assessmentId, a.id), isNull(gameQuestions.archivedAt)))
    .orderBy(asc(gameQuestions.sortOrder), asc(gameQuestions.id));
  const slots = placeQuestions(a.game, settings, questions);
  if (slots.length === 0) return <Blocked message="This assessment has no questions yet." href={exitHref} />;

  return (
    <GameRunner
      game={a.game}
      assessmentId={a.id}
      preview={preview}
      autostart={sp.autostart === "1"}
      settings={settings}
      initialSlots={slots}
      freeRestarts={a.freeRestarts}
      endsWhen={GAMES[a.game].endsWhen}
      requiredCount={
        Number(settings.requiredInteractions ?? 0) > 0
          ? Math.min(Number(settings.requiredInteractions), slots.length)
          : slots.length
      }
      exitHref={exitHref}
      info={{
        title: a.title,
        gameName: GAMES[a.game].name,
        description: a.description,
        instructions: a.instructions,
        passingScore: a.passingScore,
        questionCount: slots.length,
        maxAttempts: a.maxAttempts,
        attemptsUsed,
        timeLimitSeconds: a.timeLimitSeconds,
        requireFullscreen: a.requireFullscreen,
        preview,
        arcade,
        maxPoints,
        exitLabel,
      }}
    />
  );
}

function Blocked({ message, href }: { message: string; href: string }) {
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="w-full max-w-md rounded-[16px] border border-[var(--color-line)] bg-[var(--color-surface)] p-8 text-center">
        <h1 className="font-[family-name:var(--font-display-src)] text-xl font-bold">Not available</h1>
        <p className="mt-2 text-[var(--color-muted)]">{message}</p>
        <Link href={href} className="btn btn-primary mt-6 inline-flex">Go back</Link>
      </div>
    </div>
  );
}
