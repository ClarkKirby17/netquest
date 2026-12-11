import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { db, instructorProfiles, sections, courses, users } from "@/db";
import { requireRole } from "@/lib/guard";
import { PageHead } from "@/components/ui";
import EnrollForm from "@/components/app/EnrollForm";

export default async function AdminAddStudentsPage() {
  await requireRole("admin", "superadmin");
  /* Only sections with an instructor can take students. */
  const rows = await db
    .select({ id: sections.id, section: sections.name, course: courses.name, instructor: users.fullName })
    .from(sections)
    .innerJoin(courses, eq(courses.id, sections.courseId))
    .innerJoin(instructorProfiles, eq(instructorProfiles.sectionId, sections.id))
    .innerJoin(users, eq(users.id, instructorProfiles.userId))
    .orderBy(asc(courses.name), asc(sections.name));

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/users" className="mb-4 inline-flex items-center gap-1.5 text-sm text-[var(--color-muted)] hover:text-[var(--color-signal)]">
        <ArrowLeft size={14} /> Users
      </Link>
      <PageHead title="Add students" sub="Enroll students into a section. Its instructor is told in their notifications." />
      <EnrollForm sections={rows.map((r) => ({ id: r.id, label: `${r.course} · ${r.section} (${r.instructor})` }))} />
    </div>
  );
}
