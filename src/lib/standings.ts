import { desc, eq } from "drizzle-orm";
import { db, gamification, sections, studentProfiles, users } from "@/db";

export type Scope = "class" | "section" | "all";
export const SCOPES: readonly Scope[] = ["class", "section", "all"];

export type Standing = {
  userId: number;
  name: string;
  section: string;
  points: number;
  badges: number;
  level: number;
  rank: number; // ties share a rank: 1, 2, 2, 4
};

/**
 * Active students ranked by points, within the viewer's class (same
 * professor), section, or everyone. Shared by the leaderboard and the
 * dashboard so they never disagree.
 */
export async function standings(userId: number, scope: Scope) {
  const mine = await db.query.studentProfiles.findFirst({ where: eq(studentProfiles.userId, userId) });

  const rows = await db
    .select({
      userId: studentProfiles.userId,
      name: users.fullName,
      section: sections.name,
      points: studentProfiles.totalPoints,
      badges: studentProfiles.badgeCount,
      instructorId: studentProfiles.instructorId,
      sectionId: studentProfiles.sectionId,
      level: gamification.level,
    })
    .from(studentProfiles)
    .innerJoin(users, eq(users.id, studentProfiles.userId))
    .innerJoin(sections, eq(sections.id, studentProfiles.sectionId))
    .leftJoin(gamification, eq(gamification.userId, studentProfiles.userId))
    .where(eq(users.status, "active"))
    .orderBy(desc(studentProfiles.totalPoints), users.fullName)
    .limit(500);

  const inScope = rows.filter((r) => {
    if (scope === "section") return r.sectionId === mine?.sectionId;
    if (scope === "class") return r.instructorId === mine?.instructorId;
    return true;
  });

  let rank = 0;
  let prev: number | null = null;
  const ranked: Standing[] = inScope.map((r, i) => {
    if (r.points !== prev) rank = i + 1;
    prev = r.points;
    return {
      userId: r.userId,
      name: r.name,
      section: r.section,
      points: r.points,
      badges: r.badges,
      level: r.level ?? 1,
      rank,
    };
  });

  const meIndex = ranked.findIndex((r) => r.userId === userId);
  const me = meIndex >= 0 ? ranked[meIndex] : null;
  /* The nearest person strictly ahead on points (skips ties). */
  const ahead = me ? [...ranked.slice(0, meIndex)].reverse().find((r) => r.points > me.points) ?? null : null;

  return { rows: ranked, me, ahead };
}

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
