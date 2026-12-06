import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireRole } from "@/lib/guard";
import { moduleOptions } from "@/lib/game-assessments/admin";
import { Card, PageHead, Empty } from "@/components/ui";
import { DetailsFields } from "@/components/game-assessments/DetailsFields";
import { FlashBanner } from "@/components/game-assessments/FlashBanner";
import { createAssessment } from "../actions";
import SubmitButton from "@/components/ui/SubmitButton";

export default async function NewGameAssessmentPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; kind?: string; game?: string }>;
}) {
  await requireRole("admin", "superadmin");
  const sp = await searchParams;
  const kind = sp.kind === "arcade" ? "arcade" : "module";
  /* A Net CLI game outside modules is a final assessment level. */
  const final = kind === "arcade" && sp.game === "net-cli";
  const home = final ? "/admin/assessment-task" : kind === "arcade" ? "/admin/arcade" : "/admin/game-assessments";
  const homeLabel = final ? "Assessment task" : kind === "arcade" ? "Arcade games" : "Module games";
  const mods = kind === "module" ? await moduleOptions() : [];
  const free = mods.filter((m) => m.takenBy === null).length;

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href={home}
        className="mb-5 inline-flex items-center gap-1.5 text-sm text-[var(--color-muted)] transition-colors hover:text-[var(--color-signal)]"
      >
        <ArrowLeft size={14} /> {homeLabel}
      </Link>

      <PageHead
        title={final ? "Create a final assessment level" : kind === "arcade" ? "Create an arcade game" : "Create a module game"}
        sub="Starts as a draft. Next you'll add questions, adjust the game, and preview it before publishing."
      />


      <FlashBanner error={sp.error} />

      <Card className="p-6">
        {kind === "module" && free === 0 ? (
          <Empty
            title="Every module already has a game"
            body="Each module can have one game assessment. Add a module in Curriculum, or edit an existing assessment."
            action={<Link href="/admin/modules" className="btn btn-primary px-3 py-1.5 text-[.82rem]">Curriculum</Link>}
          />
        ) : (
          <form action={createAssessment} className="space-y-6">
            <DetailsFields modules={mods} kind={kind} defaultGame={sp.game} />
            <div className="flex gap-2 border-t border-[var(--color-line)] pt-5">
              <SubmitButton className="btn btn-primary">Create draft</SubmitButton>
              <Link href={home} className="btn btn-ghost">Cancel</Link>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
