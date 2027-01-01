import type { AssessmentGame } from "@/db/schema";
import { ASSESSMENT_GAMES, GAMES } from "@/lib/game-assessments/games";
import type { ModuleOption } from "@/lib/game-assessments/admin";
import { inputCx, labelCx, helpCx } from "./styles";
import CoverField from "./CoverField";

/* Module, game, title, description, instructions. Shared by the create
   page and the Details tab. Plain form fields, no client JS. */
export function DetailsFields({
  modules,
  current,
  locked = false,
  kind = "module",
  defaultGame,
}: {
  /* Preselected game on the create page (e.g. from the Arcade games picker). */
  defaultGame?: string;
  modules: ModuleOption[];
  /* module = a module's final assessment; arcade = standalone game. */
  kind?: "module" | "arcade";
  current?: {
    id: number;
    moduleId: number | null;
    pointsPerRun?: number;
    coverUrl?: string | null;
    game: AssessmentGame;
    title: string;
    description: string;
    instructions: string;
  };
  /* True once students have played: module and game can't change. */
  locked?: boolean;
}) {
  /* A Net CLI game outside modules is a final assessment level. */
  const finalLevel = kind === "arcade" && Boolean(GAMES[(current?.game ?? defaultGame ?? "") as AssessmentGame]?.terminal);
  return (
    <div className="space-y-5">
      <input type="hidden" name="kind" value={kind} />
      {kind === "arcade" ? (
        <div className="grid gap-5 sm:grid-cols-[minmax(0,220px)_1fr]">
          <div>
            <label htmlFor="pointsPerRun" className={labelCx}>{finalLevel ? "Points for 100%" : "Points for a perfect run"}</label>
            <input
              id="pointsPerRun"
              name="pointsPerRun"
              type="number"
              min={1}
              max={500}
              required
              defaultValue={current?.pointsPerRun ?? 50}
              className={inputCx}
            />
            <p className={helpCx}>
              {finalLevel
                ? "Final assessment: 0 below the pass mark, otherwise the score\u2019s percent of this (80% = 80% of it). Only the student\u2019s best run counts."
                : "Scaled by the run\u2019s score (80% = 80% of this). Only a student\u2019s first runs each day earn points (Settings: arcade scoring runs, default 3)."}
            </p>
          </div>
          {/* Net CLI levels draw their own topology per scenario: no picture to upload. */}
          {!finalLevel && <CoverField initial={current?.coverUrl} />}
        </div>
      ) : (
      <div>
        <label htmlFor="moduleId" className={labelCx}>Module</label>
        <select
          id="moduleId"
          name="moduleId"
          required
          defaultValue={current?.moduleId ?? ""}
          disabled={locked}
          className={inputCx + " cursor-pointer"}
        >
          <option value="" disabled>Choose a module…</option>
          {modules.map((m) => {
            const takenByOther = m.takenBy !== null && m.takenBy !== current?.id;
            return (
              <option key={m.id} value={m.id} disabled={takenByOther}>
                Module {m.moduleNumber} · {m.title} ({m.lessonCount} lesson{m.lessonCount === 1 ? "" : "s"}
                {m.isPublished ? "" : ", draft"})
                {takenByOther ? " · has a game" : ""}
              </option>
            );
          })}
        </select>
        {/* A disabled select isn't posted; keep the value. */}
        {locked && current && <input type="hidden" name="moduleId" value={current.moduleId ?? ""} />}
        <p className={helpCx}>
          One game per module. It unlocks when a student finishes every lesson in the module, and passing it completes the module.
        </p>
      </div>
      )}

      <fieldset>
        <legend className={labelCx}>Game</legend>
        {/* Its own scroll area, chosen game first: the fields below stay close. */}
        <div className="grid max-h-[26rem] gap-2 overflow-y-auto rounded-[12px] border border-[var(--color-line)] p-2 sm:grid-cols-2 lg:grid-cols-3">
          {ASSESSMENT_GAMES.filter((g) => kind === "arcade" || !GAMES[g].arcadeOnly || current?.game === g)
            .sort((a, b) => Number(b === (current?.game ?? defaultGame)) - Number(a === (current?.game ?? defaultGame)))
            .map((g) => (
            <label
              key={g}
              className={
                "flex cursor-pointer flex-col gap-1 rounded-[12px] border border-[var(--color-line)] p-3.5 transition-colors " +
                "has-[:checked]:border-[var(--color-signal)] has-[:checked]:bg-[var(--color-signal-soft)] " +
                (locked ? "pointer-events-none opacity-60" : "hover:border-[var(--color-muted)]")
              }
            >
              <span className="flex items-center gap-2">
                <input
                  type="radio"
                  name="game"
                  value={g}
                  required
                  defaultChecked={current ? current.game === g : g === (ASSESSMENT_GAMES.includes(defaultGame as AssessmentGame) ? defaultGame : "network-explorer")}
                  disabled={locked}
                  className="accent-[var(--color-signal)]"
                />
                <span className="font-semibold">{GAMES[g].name}</span>
              </span>
              <span className="text-xs text-[var(--color-muted)]">{GAMES[g].tagline}</span>
            </label>
          ))}
        </div>
        {locked && current && <input type="hidden" name="game" value={current.game} />}
        {current && !locked && (
          <p className={helpCx}>Changing the game resets its settings and clears where questions are placed.</p>
        )}
        {locked && (
          <p className={helpCx}>Students have played this, so its {kind === "arcade" ? "" : "module and "}game {kind === "arcade" ? "is" : "are"} fixed.</p>
        )}
      </fieldset>

      <div>
        <label htmlFor="title" className={labelCx}>Title</label>
        <input
          id="title"
          name="title"
          required
          minLength={2}
          maxLength={160}
          defaultValue={current?.title}
          placeholder="Explore the lab: network devices"
          className={inputCx}
        />
      </div>

      <div>
        <label htmlFor="description" className={labelCx}>Description</label>
        <textarea
          id="description"
          name="description"
          rows={2}
          maxLength={2000}
          defaultValue={current?.description}
          placeholder={kind === "arcade" ? "Shown on the game's tile on the Arcade games page." : "Shown on the module page above the Play button."}
          className={inputCx}
        />
      </div>

      <div>
        <label htmlFor="instructions" className={labelCx}>Instructions</label>
        <textarea
          id="instructions"
          name="instructions"
          rows={4}
          maxLength={4000}
          defaultValue={current?.instructions}
          placeholder={"Walk up to each device and press E (or tap Interact).\nAnswer its question to continue."}
          className={inputCx}
        />
        <p className={helpCx}>Shown before the game starts. Controls are explained automatically.</p>
      </div>
    </div>
  );
}
