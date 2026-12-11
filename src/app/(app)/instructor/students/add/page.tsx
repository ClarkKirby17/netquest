import Link from "next/link";
import { eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { db, instructorProfiles, sections, courses } from "@/db";
import { requireRole } from "@/lib/guard";
import { PageHead } from "@/components/ui";
import EnrollForm from "@/components/app/EnrollForm";

export default async function AddStudentsPage() {
  const me = await requireRole("instructor");
  const [mine] = await db
    .select({ section: sections.name, course: courses.name })
    .from(instructorProfiles)
    .innerJoin(sections, eq(sections.id, instructorProfiles.sectionId))
    .innerJoin(courses, eq(courses.id, sections.courseId))
    .where(eq(instructorProfiles.userId, me.userId));

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/instructor/students" className="mb-4 inline-flex items-center gap-1.5 text-sm text-[var(--color-muted)] hover:text-[var(--color-signal)]">
        <ArrowLeft size={14} /> Students
      </Link>
      <PageHead title="Add students" sub="Enroll your class yourself, without the registration page." />
      <EnrollForm sectionLabel={mine ? `${mine.course} · ${mine.section}` : "your section"} />
    </div>
  );
}
