import { Card, CardHead } from "@/components/ui";
import type { GameAssessment } from "@/db/schema";
import { GAMES } from "@/lib/game-assessments/games";
import { updateGameSettings, updateRules } from "@/app/(app)/admin/game-assessments/actions";
import { inputCx, labelCx, helpCx } from "./styles";
import SubmitButton from "@/components/ui/SubmitButton";

/* Two forms: rules every game shares, and the settings only this game has. */
export function SettingsForms({
  a,
  settings,
}: {
  a: GameAssessment;
  settings: Record<string, unknown>;
}) {
  const info = GAMES[a.game];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHead title="Assessment rules" sub="Grading, attempts and focus rules." />
        <form action={updateRules} className="space-y-4 p-5">
          <input type="hidden" name="id" value={a.id} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="passingScore" className={labelCx}>Passing score (%)</label>
              <input id="passingScore" name="passingScore" type="number" min={1} max={100} required defaultValue={a.passingScore} className={inputCx} />
            </div>
            <div>
              <label htmlFor="maxAttempts" className={labelCx}>Attempts allowed</label>
              <input id="maxAttempts" name="maxAttempts" type="number" min={0} max={50} required defaultValue={a.maxAttempts} className={inputCx} />
              <p className={helpCx}>0 = unlimited.</p>
            </div>
            <div>
              <label htmlFor="cooldownMinutes" className={labelCx}>Wait between attempts (min)</label>
              <input id="cooldownMinutes" name="cooldownMinutes" type="number" min={0} max={10080} required defaultValue={a.cooldownMinutes} className={inputCx} />
            </div>
            <div>
              <label htmlFor="timeLimitMinutes" className={labelCx}>Time limit (min)</label>
              <input
                id="timeLimitMinutes"
                name="timeLimitMinutes"
                type="number"
                min={0}
                max={240}
                required
                defaultValue={a.timeLimitSeconds ? Math.round(a.timeLimitSeconds / 60) : 0}
                className={inputCx}
              />
              <p className={helpCx}>0 = no limit. Paused time doesn&apos;t count.</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="wrongAnswerPolicy" className={labelCx}>After a wrong answer</label>
              <select id="wrongAnswerPolicy" name="wrongAnswerPolicy" defaultValue={a.wrongAnswerPolicy} className={inputCx + " cursor-pointer"}>
                <option value="retry_with_penalty">One retry, reduced points</option>
                <option value="move_on">Move on (no retry)</option>
              </select>
            </div>
            <div>
              <label htmlFor="retryPenaltyPercent" className={labelCx}>Retry penalty (%)</label>
              <input id="retryPenaltyPercent" name="retryPenaltyPercent" type="number" min={0} max={100} required defaultValue={a.retryPenaltyPercent} className={inputCx} />
              <p className={helpCx}>50 = a correct retry earns half the points.</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="freeRestarts" className={labelCx}>Free restarts per attempt</label>
              <select id="freeRestarts" name="freeRestarts" defaultValue={String(a.freeRestarts)} className={inputCx + " cursor-pointer"}>
                {[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              <p className={helpCx}>Restarts after switching tabs or apps that don&apos;t use up an attempt.</p>
            </div>
            <label className="mt-6 flex cursor-pointer items-start gap-2.5 text-sm">
              <input type="checkbox" name="requireFullscreen" defaultChecked={a.requireFullscreen} className="mt-0.5 accent-[var(--color-signal)]" />
              <span>
                Require fullscreen
                <span className={"block " + helpCx}>Devices without fullscreen (e.g. iPhone) fall back to focus mode.</span>
              </span>
            </label>
          </div>

          <SubmitButton className="btn btn-primary">Save rules</SubmitButton>
        </form>
      </Card>

      {info.settings.length > 0 && (
      <Card>
        <CardHead title={`${info.name} settings`} sub="Only the options this game uses." />
        <form action={updateGameSettings} className="space-y-4 p-5">
          <input type="hidden" name="id" value={a.id} />
          {info.settings.map((f) => {
            const name = `s_${f.key}`;
            const value = settings[f.key];
            if (f.kind === "boolean") {
              return (
                <label key={f.key} className="flex cursor-pointer items-start gap-2.5 text-sm">
                  <input type="checkbox" name={name} defaultChecked={Boolean(value)} className="mt-0.5 accent-[var(--color-signal)]" />
                  <span>
                    {f.label}
                    {f.help && <span className={"block " + helpCx}>{f.help}</span>}
                  </span>
                </label>
              );
            }
            return (
              <div key={f.key}>
                <label htmlFor={name} className={labelCx}>{f.label}</label>
                {f.kind === "select" ? (
                  <select id={name} name={name} defaultValue={String(value)} className={inputCx + " cursor-pointer"}>
                    {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                ) : (
                  <input id={name} name={name} type="number" min={f.min} max={f.max} defaultValue={Number(value)} className={inputCx} />
                )}
                {f.help && <p className={helpCx}>{f.help}</p>}
              </div>
            );
          })}
          <p className={helpCx}>
            {info.anchors(settings).length} {info.anchorNoun.toLowerCase()} slots available with these settings.
          </p>
          <SubmitButton className="btn btn-primary">Save game settings</SubmitButton>
        </form>
      </Card>
      )}
    </div>
  );
}
