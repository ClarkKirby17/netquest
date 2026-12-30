import Link from "next/link";
import { Gamepad, Plus } from "lucide-react";
import { requireRole } from "@/lib/guard";
import { listAssessments } from "@/lib/game-assessments/admin";
import { GAMES } from "@/lib/game-assessments/games";
import { Card, PageHead, Table, Th, Td, Pill, Empty } from "@/components/ui";
import { unpublishAssessment } from "./actions";
import { FlashBanner } from "@/components/game-assessments/FlashBanner";
import SubmitButton from "@/components/ui/SubmitButton";

const fmt = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

export default async function GameAssessmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; saved?: string; error?: string }>;
}) {
  await requireRole("admin", "superadmin");
  const sp = await searchParams;
  /* Arcade games have their own page (/admin/arcade). */
  const all = (await listAssessments()).filter((r) => r.a.kind === "module");
  const status = sp.status === "published" || sp.status === "draft" ? sp.status : "all";
  const rows = status === "all" ? all : all.filter((r) => r.a.status === status);

  const filters = [
    ["all", `All (${all.length})`],
    ["published", `Published (${all.filter((r) => r.a.status === "published").length})`],
    ["draft", `Drafts (${all.filter((r) => r.a.status === "draft").length})`],
  ] as const;

  return (
    /* data-wide: this page uses the full width of the screen (see AppShell). */
    <div data-wide>
      <PageHead
        title="Module games"
        sub="Each module's final assessment. A module with a published game completes when its lessons are finished and the game is passed."
        action={
          <Link href="/admin/game-assessments/new" className="btn btn-primary">
            <Plus size={16} /> New module game
          </Link>
        }
      />

      <FlashBanner saved={sp.saved} error={sp.error} />

      <div className="mb-4 flex flex-wrap gap-2">
        {filters.map(([value, label]) => (
          <Link
            key={value}
            href={value === "all" ? "/admin/game-assessments" : `/admin/game-assessments?status=${value}`}
            className={
              "rounded-full border px-3 py-1.5 text-[.82rem] transition-colors " +
              (status === value
                ? "border-[var(--color-signal)] bg-[var(--color-signal-soft)] text-[var(--color-signal)]"
                : "border-[var(--color-line)] text-[var(--color-muted)] hover:border-[var(--color-muted)]")
            }
          >
            {label}
          </Link>
        ))}
      </div>

      <Card>
        {rows.length === 0 ? (
          <Empty
            icon={Gamepad}
            title={all.length === 0 ? "No game assessments yet" : "Nothing matches this filter"}
            body={
              all.length === 0
                ? "Pick a module, choose one of the five games, and add the questions students answer while they play."
                : undefined
            }
            action={
              all.length === 0 ? (
                <Link href="/admin/game-assessments/new" className="btn btn-primary px-3 py-1.5 text-[.82rem]">
                  Create assessment
                </Link>
              ) : undefined
            }
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Module</Th>
                <Th>Assessment</Th>
                <Th>Game</Th>
                <Th className="text-right">Graded</Th>
                <Th className="text-right">Pass mark</Th>
                <Th>Status</Th>
                <Th>Updated</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const game = GAMES[r.a.game];
                return (
                  <tr key={r.a.id} className="transition-colors hover:bg-[rgba(255,255,255,.02)]">
                    <Td className="w-[1%] whitespace-nowrap">
                      {r.a.kind === "arcade" ? (
                        <Pill tone="wire">arcade</Pill>
                      ) : (
                        <div className="flex items-center gap-3">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[var(--color-line)] font-[family-name:var(--font-mono-src)] text-[.8rem] font-semibold text-[var(--color-signal)]">
                            M{r.moduleNumber}
                          </span>
                          <span className="text-[.88rem]">{r.moduleTitle}</span>
                        </div>
                      )}
                    </Td>
                    <Td className="font-medium">
                      <Link href={`/admin/game-assessments/${r.a.id}`} className="hover:text-[var(--color-signal)]">
                        {r.a.title}
                      </Link>
                    </Td>
                    <Td className="whitespace-nowrap">
                      <div className="font-medium">{game.name}</div>
                      <div className="max-w-[22rem] truncate text-[.78rem] text-[var(--color-muted)]" title={game.tagline}>
                        {game.tagline}
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap text-right">
                      <span className="font-medium">{r.questionCount}</span>{" "}
                      <span className="text-[.78rem] text-[var(--color-muted)]">{game.skill ? game.skill.noun : "questions"}</span>
                    </Td>
                    <Td className="whitespace-nowrap text-right">
                      {r.a.kind === "arcade" ? `${r.a.pointsPerRun} pts` : `${r.a.passingScore}%`}
                    </Td>
                    <Td>{r.a.status === "published" ? <Pill tone="signal">published</Pill> : <Pill>draft</Pill>}</Td>
                    <Td className="whitespace-nowrap">
                      <div className="text-[.85rem]">{fmt.format(r.a.updatedAt)}</div>
                      <div className="text-[.74rem] text-[var(--color-muted)]">created {fmt.format(r.a.createdAt)}</div>
                    </Td>
                    <Td className="w-[1%] whitespace-nowrap text-right">
                      <div className="flex justify-end gap-2">
                        <Link href={`/admin/game-assessments/${r.a.id}?tab=questions`} className="btn btn-ghost px-3 py-1.5 text-[.82rem]">
                          Edit
                        </Link>
                        <Link href={`/admin/game-assessments/${r.a.id}?tab=preview`} className="btn btn-ghost px-3 py-1.5 text-[.82rem]">
                          Preview
                        </Link>
                        {r.a.status === "published" && (
                          <form action={unpublishAssessment}>
                            <input type="hidden" name="id" value={r.a.id} />
                            <input type="hidden" name="from" value="list" />
                            <SubmitButton className="btn btn-ghost px-3 py-1.5 text-[.82rem]">Unpublish</SubmitButton>
                          </form>
                        )}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
