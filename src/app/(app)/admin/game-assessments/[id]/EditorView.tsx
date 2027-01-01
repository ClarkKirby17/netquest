import Link from "next/link";
import { CLI_LEVELS, CLI_LEVEL_KEYS, CLI_TOPOLOGIES, CLI_TOPOLOGY_KEYS, scenarioList } from "@/lib/cli-levels";
import { adminHomeFor, adminHomeLabel } from "@/lib/game-assessments/admin-paths";
import { notFound, redirect } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, Check, MapPin, Pencil, Trash2, X } from "lucide-react";
import { requireRole } from "@/lib/guard";
import {
  assessmentForEditor, moduleOptions, publishProblems, type EditorQuestion,
} from "@/lib/game-assessments/admin";
import { skillGame } from "@/lib/skill";
import { GAMES, QUESTION_TYPE_LABEL } from "@/lib/game-assessments/games";
import { Card, CardHead, PageHead, Pill, Empty } from "@/components/ui";
import { FlashBanner } from "@/components/game-assessments/FlashBanner";
import { DetailsFields } from "@/components/game-assessments/DetailsFields";
import { SettingsForms } from "@/components/game-assessments/SettingsForms";
import QuestionBuilder from "@/components/game-assessments/QuestionBuilder";
import { inputCx, labelCx } from "@/components/game-assessments/styles";
import {
  deleteAssessment, deleteCliObjective, deleteQuestion, moveCliObjective, moveQuestion, publishAssessment,
  unpublishAssessment, updateDetails,
} from "../actions";
import CliObjectiveForm from "@/components/game-assessments/CliObjectiveForm";
import SubmitButton from "@/components/ui/SubmitButton";

const TABS = [
  ["details", "Details"],
  ["settings", "Settings"],
  ["questions", "Questions"],
  ["preview", "Preview"],
] as const;
type Tab = (typeof TABS)[number][0];

export type EditorProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; saved?: string; error?: string; edit?: string }>;
};

export async function GameAssessmentEditorView({ params, searchParams }: EditorProps, base: string) {
  await requireRole("admin", "superadmin");
  const { id: raw } = await params;
  const sp = await searchParams;
  const id = Number(raw);
  if (!id) notFound();

  const data = await assessmentForEditor(id);
  if (!data) notFound();
  const { a, module: mod, questions, settings, realSessions, cliObjectives } = data;
  /* Opened under the other section (old link, redirect after a save): move over, keeping the tab and messages. */
  const home = adminHomeFor(a);
  if (home !== base) {
    const qs = new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === "string")).toString();
    redirect(`${home}/${id}${qs ? `?${qs}` : ""}`);
  }
  const info = GAMES[a.game];
  const tab: Tab = (TABS.map((t) => t[0]) as string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "details";
  const terminal = Boolean(GAMES[a.game].terminal);
  const problems = publishProblems({ game: a.game, passingScore: a.passingScore, settings, questions, cliObjectiveCount: cliObjectives.length });
  const skill = info.skill ?? null;
  /* Skill games: decisions per run at the game's difficulty setting. */
  const skillRounds = skill ? skillGame(a.game)?.rounds(String(settings.difficulty ?? "easy")) ?? 0 : 0;
  const itemCount = terminal ? cliObjectives.length : skill ? skillRounds : questions.length;
  const itemWord = terminal ? "objective" : skill ? skill.noun.replace(/s$/, "") : "question";
  const published = a.status === "published";
  const totalPoints = questions.reduce((n, q) => n + q.points, 0);

  return (
    <>
      <Link
        href={home}
        className="mb-5 inline-flex items-center gap-1.5 text-sm text-[var(--color-muted)] transition-colors hover:text-[var(--color-signal)]"
      >
        <ArrowLeft size={14} /> {adminHomeLabel(a)}
      </Link>

      <PageHead
        eyebrow={mod ? `module ${mod.moduleNumber} · ${info.name}` : home === "/admin/assessment-task" ? `final assessment · ${info.name}` : `arcade game · ${info.name}`}
        title={a.title}
        sub={
          mod
            ? `${mod.title} · ${questions.length} question${questions.length === 1 ? "" : "s"} · ${totalPoints} pts · pass at ${a.passingScore}%`
            : `${itemCount} ${itemWord}${itemCount === 1 ? "" : "s"} · up to ${a.pointsPerRun} leaderboard points per run`
        }
        action={
          <div className="flex items-center gap-2">
            {published ? <Pill tone="signal">published</Pill> : <Pill>draft</Pill>}
            {published ? (
              <form action={unpublishAssessment}>
                <input type="hidden" name="id" value={a.id} />
                <input type="hidden" name="tab" value={tab} />
                <SubmitButton className="btn btn-ghost">Unpublish</SubmitButton>
              </form>
            ) : (
              <form action={publishAssessment}>
                <input type="hidden" name="id" value={a.id} />
                <input type="hidden" name="tab" value={tab} />
                <SubmitButton
                  className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={problems.length > 0}
                  title={problems[0]}
                >
                  Publish
                </SubmitButton>
              </form>
            )}
          </div>
        }
      />

      <FlashBanner saved={sp.saved} error={sp.error} />

      {terminal && cliObjectives.some((o) => o.isStarter) && (
        <div className="mb-4 rounded-[12px] border border-[rgba(0,201,255,.35)] bg-[var(--color-wire-soft)] px-4 py-3 text-sm">
          <strong className="text-[var(--color-wire)]">Starter objectives.</strong>{" "}
          Students can already play this game with the sample objectives below. They&apos;re removed automatically as
          soon as you add an objective of your own.
        </div>
      )}

      {questions.some((q) => q.isStarter) && (
        <div className="mb-4 rounded-[12px] border border-[rgba(0,201,255,.35)] bg-[var(--color-wire-soft)] px-4 py-3 text-sm">
          <strong className="text-[var(--color-wire)]">Starter questions.</strong>{" "}
          Students can already play this game with the sample questions below. They&apos;re removed automatically as
          soon as you add a question of your own.
        </div>
      )}

      {!published && problems.length > 0 && (
        <Card className="mb-4 p-5">
          <h2 className="text-[.95rem] font-semibold">Before publishing</h2>
          <ul className="mt-2 space-y-1.5 text-sm text-[var(--color-muted)]">
            {problems.map((p) => (
              <li key={p} className="flex items-start gap-2">
                <X size={14} className="mt-0.5 shrink-0 text-[var(--color-warn)]" aria-hidden />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <nav className="mb-4 flex overflow-x-auto border-b border-[var(--color-line)] [scrollbar-width:none] sm:gap-1" aria-label="Assessment sections">
        {TABS.map(([key, label]) => (
          <Link
            key={key}
            href={`${base}/${a.id}?tab=${key}`}
            aria-current={tab === key ? "page" : undefined}
            className={
              "-mb-px whitespace-nowrap border-b-2 px-3 py-3 text-sm sm:px-4 transition-colors " +
              (tab === key
                ? "border-[var(--color-signal)] text-[var(--color-signal)]"
                : "border-transparent text-[var(--color-muted)] hover:text-[var(--color-text)]")
            }
          >
            {key === "questions" && terminal ? "Objectives" : key === "questions" && skill ? "Scoring" : label}
            {key === "questions" && <span className="ml-1.5 text-xs opacity-70">{itemCount}</span>}
          </Link>
        ))}
      </nav>

      {tab === "details" && (
        <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
          <Card className="p-6">
            <form action={updateDetails} className="space-y-6">
              <input type="hidden" name="id" value={a.id} />
              <DetailsFields modules={a.kind === "module" ? await moduleOptions() : []} kind={a.kind} current={a} locked={realSessions > 0} />
              <SubmitButton className="btn btn-primary">Save details</SubmitButton>
            </form>
          </Card>

          <div className="space-y-4">
            <Card className="p-5">
              <h2 className="text-[.95rem] font-semibold">Activity</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-[var(--color-muted)]">Student sessions</dt><dd>{realSessions}</dd></div>
                <div className="flex justify-between"><dt className="text-[var(--color-muted)]">Created</dt><dd>{a.createdAt.toLocaleDateString()}</dd></div>
                <div className="flex justify-between"><dt className="text-[var(--color-muted)]">Last updated</dt><dd>{a.updatedAt.toLocaleDateString()}</dd></div>
                {a.publishedAt && (
                  <div className="flex justify-between"><dt className="text-[var(--color-muted)]">First published</dt><dd>{a.publishedAt.toLocaleDateString()}</dd></div>
                )}
              </dl>
            </Card>

            <Card className="p-5">
              <h2 className="text-[.95rem] font-semibold text-[var(--color-alert)]">Danger zone</h2>
              <p className="mt-1 text-sm text-[var(--color-muted)]">
                Deletes this assessment and its questions. The module and its lessons are kept.
              </p>
              {realSessions > 0 && (
                <p className="mt-2 rounded-[8px] border border-[rgba(255,77,109,.3)] bg-[rgba(255,77,109,.08)] px-3 py-2 text-sm text-[var(--color-alert)]">
                  Students have played it: their {realSessions} session{realSessions === 1 ? "" : "s"} and scores on this game will be erased
                  for good. XP they already earned and modules they already completed are kept.
                </p>
              )}
              {published && (
                <p className="mt-2 text-sm text-[var(--color-muted)]">
                  Until the module gets a new published game, students can read its lessons but can&apos;t complete it, so the next module stays locked.
                </p>
              )}
              <form action={deleteAssessment} className="mt-4 space-y-2">
                <input type="hidden" name="id" value={a.id} />
                <label htmlFor="confirm" className={labelCx}>Type DELETE to confirm</label>
                <input id="confirm" name="confirm" autoComplete="off" required pattern="DELETE" className={inputCx} />
                <SubmitButton className="btn border border-[rgba(255,77,109,.3)] bg-[rgba(255,77,109,.08)] text-[var(--color-alert)] hover:bg-[rgba(255,77,109,.16)]">
                  {realSessions > 0 ? "Delete assessment and attempts" : "Delete assessment"}
                </SubmitButton>
              </form>
            </Card>
          </div>
        </div>
      )}

      {tab === "settings" && <SettingsForms a={a} settings={settings} />}

      {tab === "questions" && terminal && scenarioList(a.cliScenarios).some(Boolean) && (
        /* NET CLI with topologies and levels: sites are managed per level on the Assessment task page. */
        <Card className="p-6">
          <h2 className="font-semibold">Sites and tasks are managed per level</h2>
          <p className="mt-1 max-w-2xl text-sm text-[var(--color-muted)]">
            {a.title} has Easy, Medium and Hard, each with sites for every topology. Add, edit, duplicate or delete sites, and set each
            level&apos;s time and points, on the Assessment task page.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {CLI_LEVEL_KEYS.map((l) => (
              <Link key={l} href={`/admin/assessment-task?level=${l}`} className="btn btn-ghost">
                Manage {CLI_LEVELS[l].label}
              </Link>
            ))}
          </div>
        </Card>
      )}
      {tab === "questions" && terminal && !scenarioList(a.cliScenarios).some(Boolean) && (
        <ObjectivesTab assessmentId={a.id} objectives={cliObjectives} />
      )}

      {tab === "questions" && skill && (
        <Card className="p-5">
          <h2 className="text-[.95rem] font-semibold">No questions needed</h2>
          <p className="mt-1 max-w-prose text-sm text-[var(--color-muted)]">
            {info.name} is graded on play. Every run is built fresh for the student, and their score is the share of {skill.noun} they
            handled correctly. Set the pass mark, attempts and time limit in Settings, then publish.
          </p>
        </Card>
      )}

      {tab === "questions" && !terminal && !skill && (
        <QuestionsTab
          assessmentId={a.id}
          game={a.game}
          questions={questions}
          settings={settings}
          editId={Number(sp.edit) || 0}
        />
      )}

      {tab === "preview" && (
        <PreviewTab
          title={a.title}
          description={a.description}
          instructions={a.instructions}
          passingScore={a.passingScore}
          maxAttempts={a.maxAttempts}
          timeLimitSeconds={a.timeLimitSeconds}
          gameName={info.name}
          questions={questions}
          previewHref={`/games/${a.game}/${a.id}?preview=1`}
          realGame={info.playable}
          objectives={terminal ? cliObjectives.map((o) => o.label) : null}
          cliPicks={terminal ? cliPreviewPicks(a) : null}
          skill={skill ? { noun: skill.noun, rounds: skillRounds } : null}
        />
      )}
    </>
  );
}

/* ─────────────────────────── objectives tab (Net CLI) ─────────────────────────── */

function ObjectivesTab({
  assessmentId,
  objectives,
}: {
  assessmentId: number;
  objectives: { id: number; label: string; isStarter: boolean }[];
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Card>
        <CardHead
          title="Objectives"
          sub="Graded on the router's final configuration, so any valid commands that get there count. The score is the share met."
        />
        {objectives.length === 0 ? (
          <Empty title="No objectives yet" body="Add the first one on the right." />
        ) : (
          <ol className="divide-y divide-[var(--color-line)]">
            {objectives.map((o, i) => (
              <li key={o.id} className="flex items-center gap-3 px-5 py-3.5">
                <span className="font-[family-name:var(--font-mono-src)] text-xs text-[var(--color-muted)]">{i + 1}</span>
                <span className="min-w-0 flex-1">{o.label}</span>
                {o.isStarter && <Pill>starter</Pill>}
                <div className="flex shrink-0 gap-1">
                  <form action={moveCliObjective}>
                    <input type="hidden" name="id" value={o.id} />
                    <input type="hidden" name="assessmentId" value={assessmentId} />
                    <input type="hidden" name="dir" value="up" />
                    <SubmitButton disabled={i === 0} className="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-text)] disabled:opacity-30" aria-label="Move up">
                      <ArrowUp size={14} />
                    </SubmitButton>
                  </form>
                  <form action={moveCliObjective}>
                    <input type="hidden" name="id" value={o.id} />
                    <input type="hidden" name="assessmentId" value={assessmentId} />
                    <input type="hidden" name="dir" value="down" />
                    <SubmitButton disabled={i === objectives.length - 1} className="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-text)] disabled:opacity-30" aria-label="Move down">
                      <ArrowDown size={14} />
                    </SubmitButton>
                  </form>
                  <form action={deleteCliObjective}>
                    <input type="hidden" name="id" value={o.id} />
                    <input type="hidden" name="assessmentId" value={assessmentId} />
                    <SubmitButton className="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-alert)]" aria-label="Remove objective">
                      <Trash2 size={14} />
                    </SubmitButton>
                  </form>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <Card className="h-fit">
        <CardHead title="Add an objective" sub="The briefing students see is the Instructions field on Details. The time limit is on Settings." />
        <div className="p-5">
          <CliObjectiveForm key={`new-${objectives.length}`} assessmentId={assessmentId} />
        </div>
      </Card>
    </div>
  );
}

/* ─────────────────────────── questions tab ─────────────────────────── */

function QuestionsTab({
  assessmentId,
  game,
  questions,
  settings,
  editId,
}: {
  assessmentId: number;
  game: keyof typeof GAMES;
  questions: EditorQuestion[];
  settings: Record<string, unknown>;
  editId: number;
}) {
  const info = GAMES[game];
  const anchors = info.anchors(settings);
  const anchorLabel = new Map(anchors.map((x) => [x.key, x.label]));
  const editing = questions.find((q) => q.id === editId && !q.answered);

  const builderProps = (exceptId?: number) => ({
    assessmentId,
    types: info.questionTypes,
    anchorNoun: info.anchorNoun,
    anchors,
    usedAnchors: questions.filter((q) => q.anchor && q.id !== exceptId).map((q) => q.anchor!) ,
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Card>
        <CardHead title="Questions" sub="In the order students meet them when placed automatically." />
        {questions.length === 0 ? (
          <Empty title="No questions yet" body={`Add the first one on the right. Each question sits on a ${info.anchorNoun.toLowerCase()} in the game.`} />
        ) : (
          <ol className="divide-y divide-[var(--color-line)]">
            {questions.map((q, i) => (
              <li key={q.id} className={"px-5 py-4 " + (q.id === editing?.id ? "bg-[var(--color-signal-soft)]" : "")}>
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 font-[family-name:var(--font-mono-src)] text-xs text-[var(--color-muted)]">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                      <Pill tone="wire">{QUESTION_TYPE_LABEL[q.type]}</Pill>
                      {q.isStarter && <Pill>starter</Pill>}
                      <Pill>{q.points} pt{q.points === 1 ? "" : "s"}</Pill>
                      <Pill tone={q.anchor ? "muted" : "warn"}>
                        <MapPin size={10} aria-hidden />
                        {q.anchor ? anchorLabel.get(q.anchor) ?? q.anchor : "auto"}
                      </Pill>
                      {q.answered && <Pill tone="warn">answered · locked</Pill>}
                    </div>
                    {q.scenario && (
                      <pre className="mb-1.5 whitespace-pre-wrap rounded-[8px] border border-[var(--color-line)] bg-[rgba(255,255,255,.02)] px-3 py-2 font-[family-name:var(--font-mono-src)] text-[.75rem] text-[var(--color-muted)]">
                        {q.scenario}
                      </pre>
                    )}
                    <p className="font-medium">{q.prompt}</p>
                    <AnswerKey q={q} />
                  </div>
                  <div className="flex shrink-0 flex-col gap-1">
                    <div className="flex gap-1">
                      <form action={moveQuestion}>
                        <input type="hidden" name="id" value={q.id} />
                        <input type="hidden" name="assessmentId" value={assessmentId} />
                        <input type="hidden" name="dir" value="up" />
                        <SubmitButton disabled={i === 0} className="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-text)] disabled:opacity-30" aria-label="Move up">
                          <ArrowUp size={14} />
                        </SubmitButton>
                      </form>
                      <form action={moveQuestion}>
                        <input type="hidden" name="id" value={q.id} />
                        <input type="hidden" name="assessmentId" value={assessmentId} />
                        <input type="hidden" name="dir" value="down" />
                        <SubmitButton disabled={i === questions.length - 1} className="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-text)] disabled:opacity-30" aria-label="Move down">
                          <ArrowDown size={14} />
                        </SubmitButton>
                      </form>
                    </div>
                    <div className="flex gap-1">
                      {!q.answered && (
                        <Link
                          href={`/admin/game-assessments/${assessmentId}?tab=questions&edit=${q.id}`}
                          className="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-signal)]"
                          aria-label="Edit question"
                        >
                          <Pencil size={14} />
                        </Link>
                      )}
                      <form action={deleteQuestion}>
                        <input type="hidden" name="id" value={q.id} />
                        <input type="hidden" name="assessmentId" value={assessmentId} />
                        <SubmitButton className="p-1.5 text-[var(--color-muted)] hover:text-[var(--color-alert)]" aria-label={q.answered ? "Archive question" : "Delete question"}>
                          <Trash2 size={14} />
                        </SubmitButton>
                      </form>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <Card className="h-fit">
        <CardHead title={editing ? "Edit question" : "Add a question"} sub={editing ? "Changes replace the answers." : undefined} />
        <div className="p-5">
          {editing ? (
            <QuestionBuilder key={`edit-${editing.id}`} {...builderProps(editing.id)} initial={editing} />
          ) : (
            /* Keyed on the count so the form clears after each save. */
            <QuestionBuilder key={`new-${questions.length}`} {...builderProps()} />
          )}
        </div>
      </Card>
    </div>
  );
}

function AnswerKey({ q }: { q: EditorQuestion }) {
  if (q.type === "matching") {
    const lefts = q.choices.filter((c) => c.side === "left");
    return (
      <ul className="mt-2 space-y-1 text-sm text-[var(--color-muted)]">
        {lefts.map((l) => (
          <li key={l.id}>
            {l.label} <span aria-hidden>↔</span><span className="sr-only">matches</span>{" "}
            {q.choices.find((c) => c.side === "right" && c.pairKey === l.pairKey)?.label}
          </li>
        ))}
      </ul>
    );
  }
  if (q.type === "ordering") {
    return (
      <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-sm text-[var(--color-muted)]">
        {[...q.choices]
          .sort((x, y) => (x.correctPosition ?? 0) - (y.correctPosition ?? 0))
          .map((c) => <li key={c.id}>{c.label}</li>)}
      </ol>
    );
  }
  return (
    <ul className="mt-2 space-y-1 text-sm">
      {q.choices.map((c) => (
        <li key={c.id} className={"flex items-center gap-1.5 " + (c.isCorrect ? "text-[var(--color-signal)]" : "text-[var(--color-muted)]")}>
          {c.isCorrect ? <Check size={13} aria-hidden /> : <span className="inline-block w-[13px]" />}
          {c.label}
          {c.isCorrect && <span className="sr-only">(correct)</span>}
        </li>
      ))}
    </ul>
  );
}

/* ─────────────────────────── preview tab ─────────────────────────── */

/* NET CLI with topologies/levels: one preview link per topology × level. */
function cliPreviewPicks(a: { id: number; game: string; cliScenarios: unknown }) {
  const scen = scenarioList(a.cliScenarios);
  if (!scen.some(Boolean)) return null;
  const topos = [...CLI_TOPOLOGY_KEYS.filter((k) => scen.some((x) => x?.topology === k)), ...(scen.some((x) => x && !x.topology) ? [null] : [])];
  return topos.map((t) => ({
    label: t ? CLI_TOPOLOGIES[t].label : "Other scenarios",
    levels: CLI_LEVEL_KEYS.filter((l) => scen.some((x) => x?.level === l && (x.topology ?? null) === t)).map((l) => ({
      label: CLI_LEVELS[l].label,
      href: `/games/${a.game}/${a.id}?preview=1&level=${l}${t ? `&topology=${t}` : ""}`,
    })),
  }));
}

function PreviewTab({
  title, description, instructions, passingScore, maxAttempts, timeLimitSeconds, gameName, questions, previewHref, realGame, objectives, cliPicks, skill = null,
}: {
  /* Skill games: no questions; graded on what the player does. */
  skill?: { noun: string; rounds: number } | null;
  cliPicks?: { label: string; levels: { label: string; href: string }[] }[] | null;
  objectives: string[] | null;
  previewHref: string;
  realGame: boolean;
  title: string;
  description: string;
  instructions: string;
  passingScore: number;
  maxAttempts: number;
  timeLimitSeconds: number | null;
  gameName: string;
  questions: EditorQuestion[];
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
      <div className="space-y-4">
        <Card className="p-5">
          <p className="nq-eyebrow">What students see on the module</p>
          <h3 className="mt-3 font-[family-name:var(--font-display-src)] text-lg font-bold">{title}</h3>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">{gameName}</p>
          {description && <p className="mt-2 text-sm text-[var(--color-muted)]">{description}</p>}
          <p className="mt-3 font-[family-name:var(--font-mono-src)] text-xs text-[var(--color-muted)]">
            {skill ? `${skill.rounds} ${skill.noun} per run` : objectives ? `${objectives.length} objectives` : `${questions.length} questions`} · pass at {passingScore}% · {maxAttempts === 0 ? "unlimited attempts" : `${maxAttempts} attempt${maxAttempts === 1 ? "" : "s"}`}
            {timeLimitSeconds ? ` · ${Math.round(timeLimitSeconds / 60)} min` : ""}
          </p>
          {instructions && (
            <div className="mt-4 rounded-[10px] border border-[var(--color-line)] p-3.5 text-sm whitespace-pre-line">
              {instructions}
            </div>
          )}
          {cliPicks?.length ? (
            <div className="mt-4 space-y-3">
              <p className="text-sm font-semibold">Preview a topology and level</p>
              {cliPicks.map((t) => (
                <div key={t.label}>
                  <p className="mb-1.5 text-xs text-[var(--color-muted)]">{t.label}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {t.levels.map((l) => (
                      <Link key={l.href} href={l.href} className="btn btn-ghost justify-center px-2 py-1.5 text-[.82rem]">
                        {l.label}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
              <p className="text-xs text-[var(--color-muted)]">Each preview picks one of that pair&apos;s sites at random.</p>
            </div>
          ) : skill || (objectives ? objectives.length : questions.length) > 0 ? (
            <Link href={previewHref} className="btn btn-primary mt-4 w-full justify-center">
              Play preview
            </Link>
          ) : (
            <SubmitButton className="btn btn-primary mt-4 w-full" disabled>
              {objectives ? "Add an objective to preview" : "Add a question to preview"}
            </SubmitButton>
          )}
        </Card>
        <p className="text-xs text-[var(--color-muted)]">
          {skill
            ? "Preview runs the real flow: fullscreen, interruptions, grading and results. Pick any difficulty on the start screen. Nothing is recorded against students."
            : "Preview runs the real flow with your questions: fullscreen, interruptions, grading and results. Nothing is recorded against students."}
          {!realGame && ` ${gameName}'s own world isn't built yet, so the preview uses the foundation test room (one glowing object per question).`}
        </p>
      </div>

      {skill ? (
        <Card>
          <CardHead title="How it's graded" sub="No questions: the game itself is the test." />
          <div className="space-y-3 p-5 text-sm text-[var(--color-muted)]">
            <p>
              Every run is built fresh for the student. The score is the share of {skill.noun} they handle correctly, and the server
              replays their decisions to check them, so the score can&apos;t be faked in the browser.
            </p>
            <p>
              Students pick Easy, Medium or Hard on the start screen. Harder levels add more {skill.noun}, less time for each one and
              harder cases. The pass mark is the same on every level.
            </p>
          </div>
        </Card>
      ) : objectives ? (
        <Card>
          <CardHead title="Objectives as students see them" sub="Ticked off live in the terminal as the configuration matches." />
          {objectives.length === 0 ? (
            <Empty title="No objectives yet" />
          ) : (
            <ol className="list-decimal space-y-1.5 py-4 pl-10 pr-5 text-sm">
              {objectives.map((o, i) => <li key={i}>{o}</li>)}
            </ol>
          )}
        </Card>
      ) : (
      <Card>
        <CardHead title="Questions as students see them" sub="No answers marked. Order of answers is shuffled in the game." />
        {questions.length === 0 ? (
          <Empty title="No questions yet" />
        ) : (
          <ol className="divide-y divide-[var(--color-line)]">
            {questions.map((q, i) => (
              <li key={q.id} className="px-5 py-4">
                <p className="font-[family-name:var(--font-mono-src)] text-xs uppercase tracking-[.14em] text-[var(--color-muted)]">
                  Question {i + 1} · {q.points} pt{q.points === 1 ? "" : "s"}
                </p>
                {q.scenario && (
                  <pre className="mt-2 whitespace-pre-wrap rounded-[8px] border border-[var(--color-line)] bg-[rgba(255,255,255,.02)] px-3 py-2 font-[family-name:var(--font-mono-src)] text-[.75rem]">
                    {q.scenario}
                  </pre>
                )}
                <p className="mt-2 font-medium">{q.prompt}</p>
                {q.type === "matching" ? (
                  <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                    <ul className="space-y-1">{q.choices.filter((c) => c.side === "left").map((c) => <li key={c.id} className="rounded-[8px] border border-[var(--color-line)] px-3 py-1.5">{c.label}</li>)}</ul>
                    <ul className="space-y-1">{q.choices.filter((c) => c.side === "right").map((c) => <li key={c.id} className="rounded-[8px] border border-[var(--color-line)] px-3 py-1.5">{c.label}</li>)}</ul>
                  </div>
                ) : (
                  <ul className="mt-2 space-y-1 text-sm">
                    {q.choices.map((c) => (
                      <li key={c.id} className="rounded-[8px] border border-[var(--color-line)] px-3 py-1.5">{c.label}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        )}
      </Card>
      )}
    </div>
  );
}
