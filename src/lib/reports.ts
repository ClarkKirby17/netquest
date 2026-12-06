import { and, count, desc, eq, gte, ne, sql } from "drizzle-orm";
import {
  db, users, studentProfiles, courses, sections, modules, lessons,
  lessonProgress, moduleProgress, gameScores, gamification,
  gameAssessments, gameSessions,
} from "@/db";

/* Every dataset takes an optional instructorId. Pass it and the query
   is scoped to that professor's students; omit it for platform-wide.
   One set of queries, two audiences. */

function scoped(instructorId?: number) {
  return instructorId
    ? eq(studentProfiles.instructorId, instructorId)
    : sql`true`;
}

export async function studentProgressReport(instructorId?: number) {
  const [{ totalModules }] = await db
    .select({ totalModules: count() })
    .from(modules)
    .where(eq(modules.isPublished, true));
  const [{ totalLessons }] = await db
    .select({ totalLessons: count() })
    .from(lessons)
    .innerJoin(modules, eq(modules.id, lessons.moduleId))
    .where(eq(modules.isPublished, true));

  const rows = await db
    .select({
      id: users.id,
      name: users.fullName,
      email: users.email,
      status: users.status,
      course: courses.name,
      section: sections.name,
      professor: sql<string>`prof.full_name`,
      points: studentProfiles.totalPoints,
      badges: studentProfiles.badgeCount,
      level: gamification.level,
      xp: gamification.xp,
      streak: gamification.streakDays,
      joined: users.createdAt,
    })
    .from(studentProfiles)
    .innerJoin(users, eq(users.id, studentProfiles.userId))
    .innerJoin(courses, eq(courses.id, studentProfiles.courseId))
    .innerJoin(sections, eq(sections.id, studentProfiles.sectionId))
    .leftJoin(gamification, eq(gamification.userId, studentProfiles.userId))
    .leftJoin(sql`users as prof`, sql`prof.id = ${studentProfiles.instructorId}`)
    .where(scoped(instructorId))
    .orderBy(users.fullName);

  /* Two grouped queries instead of two per student — the previous
     version issued 2N round trips for N students. */
  const [lessonCounts, moduleCounts] = await Promise.all([
    db.select({ userId: lessonProgress.userId, n: count() })
      .from(lessonProgress)
      .where(eq(lessonProgress.completed, true))
      .groupBy(lessonProgress.userId),
    db.select({ userId: moduleProgress.userId, n: count() })
      .from(moduleProgress)
      .where(eq(moduleProgress.completed, true))
      .groupBy(moduleProgress.userId),
  ]);

  const lessonMap = new Map(lessonCounts.map((r) => [r.userId, Number(r.n)]));
  const moduleMap = new Map(moduleCounts.map((r) => [r.userId, Number(r.n)]));

  return rows.map((r) => ({
    ...r,
    lessonsDone: `${lessonMap.get(r.id) ?? 0}/${Number(totalLessons)}`,
    modulesDone: `${moduleMap.get(r.id) ?? 0}/${Number(totalModules)}`,
    joined: new Date(r.joined).toISOString().slice(0, 10),
  }));
}

/* A game-assessment ATTEMPT: an ended session that counts (not an admin
   preview, not a session set aside by a free restart). */
const countedAttempt = and(
  eq(gameSessions.isPreview, false),
  eq(gameSessions.countsAsAttempt, true),
  ne(gameSessions.status, "active")
);

/** One row per student per module game assessment. */
export async function gameResultsReport(instructorId?: number) {
  return db
    .select({
      name: users.fullName,
      email: users.email,
      section: sections.name,
      module: sql<string>`concat('M', ${modules.moduleNumber}, ' · ', ${modules.title})`,
      game: gameAssessments.title,
      attempts: count(gameSessions.id),
      best: sql<number>`max(${gameSessions.percent})`,
      passed: sql<string>`case when bool_or(${gameSessions.passed}) then 'yes' else 'no' end`,
      last: sql<string>`to_char(max(${gameSessions.endedAt}), 'YYYY-MM-DD HH24:MI')`,
    })
    .from(gameSessions)
    .innerJoin(gameAssessments, eq(gameAssessments.id, gameSessions.assessmentId))
    .innerJoin(modules, eq(modules.id, gameAssessments.moduleId))
    .innerJoin(users, eq(users.id, gameSessions.userId))
    .innerJoin(studentProfiles, eq(studentProfiles.userId, users.id))
    .innerJoin(sections, eq(sections.id, studentProfiles.sectionId))
    .where(and(countedAttempt, scoped(instructorId)))
    .groupBy(
      users.fullName, users.email, sections.name, modules.moduleNumber, modules.title,
      gameAssessments.title, gameSessions.assessmentId, gameSessions.userId
    )
    .orderBy(users.fullName);
}

export async function arcadeReport(instructorId?: number) {
  return db
    .select({
      name: users.fullName,
      email: users.email,
      game: gameScores.gameSlug,
      runs: count(gameScores.id),
      best: sql<number>`max(${gameScores.score})`,
      points: sql<number>`sum(${gameScores.pointsEarned})`,
      last: sql<string>`to_char(max(${gameScores.playedAt}), 'YYYY-MM-DD HH24:MI')`,
    })
    .from(gameScores)
    .innerJoin(users, eq(users.id, gameScores.userId))
    .innerJoin(studentProfiles, eq(studentProfiles.userId, users.id))
    .where(scoped(instructorId))
    .groupBy(users.fullName, users.email, gameScores.gameSlug, gameScores.userId)
    .orderBy(users.fullName);
}

export async function leaderboardReport(instructorId?: number) {
  const rows = await db
    .select({
      name: users.fullName,
      email: users.email,
      course: courses.name,
      section: sections.name,
      points: studentProfiles.totalPoints,
      badges: studentProfiles.badgeCount,
      level: gamification.level,
    })
    .from(studentProfiles)
    .innerJoin(users, eq(users.id, studentProfiles.userId))
    .innerJoin(courses, eq(courses.id, studentProfiles.courseId))
    .innerJoin(sections, eq(sections.id, studentProfiles.sectionId))
    .leftJoin(gamification, eq(gamification.userId, studentProfiles.userId))
    .where(and(eq(users.status, "active"), scoped(instructorId)))
    .orderBy(desc(studentProfiles.totalPoints));

  return rows.map((r, i) => ({ rank: i + 1, ...r }));
}

/** Rows → CSV, with a BOM so Excel opens UTF-8 correctly. */
export function toCsv(header: string[], rows: Record<string, unknown>[]): string {
  const esc = (v: unknown) => {
    let s = v === null || v === undefined ? "" : String(v);
    /* A student could name themselves "=HYPERLINK(...)"; Excel would run
       it as a formula when a professor opens the file. Text that starts
       like a formula is prefixed with ' so it shows as plain text. */
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [header.join(",")];
  for (const row of rows) lines.push(Object.values(row).map(esc).join(","));
  return "\uFEFF" + lines.join("\r\n");
}

export function csvResponse(filename: string, body: string) {
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

/* ───────────────────────── analytics ───────────────────────── */

export async function analytics(instructorId?: number) {
  /* Deliberately sequential.
     Firing these in parallel over Supabase's transaction pooler made
     the driver pipeline parameterised statements on shared
     connections, which crossed parameter bindings. Each query here is
     a simple aggregate over a small table, so running them in order
     costs a few hundred milliseconds and is completely predictable. */
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const byInstructor = instructorId !== undefined;

  const studentRows = byInstructor
    ? await db.select({ n: count() }).from(studentProfiles)
        .innerJoin(users, eq(users.id, studentProfiles.userId))
        .where(and(eq(users.status, "active"), eq(studentProfiles.instructorId, instructorId)))
    : await db.select({ n: count() }).from(users)
        .where(and(eq(users.role, "student"), eq(users.status, "active")));
  const students = Number(studentRows[0]?.n ?? 0);

  const moduleCountRows = await db
    .select({ n: count() })
    .from(modules)
    .where(eq(modules.isPublished, true));

  const attemptRows = byInstructor
    ? await db.select({ n: count() }).from(gameSessions)
        .innerJoin(studentProfiles, eq(studentProfiles.userId, gameSessions.userId))
        .where(and(countedAttempt, eq(studentProfiles.instructorId, instructorId)))
    : await db.select({ n: count() }).from(gameSessions).where(countedAttempt);

  const passRows = byInstructor
    ? await db.select({ n: count() }).from(gameSessions)
        .innerJoin(studentProfiles, eq(studentProfiles.userId, gameSessions.userId))
        .where(and(countedAttempt, eq(gameSessions.passed, true), eq(studentProfiles.instructorId, instructorId)))
    : await db.select({ n: count() }).from(gameSessions).where(and(countedAttempt, eq(gameSessions.passed, true)));

  const attempts = Number(attemptRows[0]?.n ?? 0);
  const passes = Number(passRows[0]?.n ?? 0);

  const moduleRows = await db
    .select({
      moduleNumber: modules.moduleNumber,
      title: modules.title,
      done: count(moduleProgress.id),
    })
    .from(modules)
    .leftJoin(
      moduleProgress,
      and(eq(moduleProgress.moduleId, modules.id), eq(moduleProgress.completed, true))
    )
    .where(eq(modules.isPublished, true))
    .groupBy(modules.id)
    .orderBy(modules.moduleNumber);

  /* Per-module game pass rate: published games, with their counted
     attempts (scoped to the professor's students when given). */
  const gameList = await db
    .select({ id: gameAssessments.id, moduleNumber: modules.moduleNumber, title: modules.title })
    .from(gameAssessments)
    .innerJoin(modules, eq(modules.id, gameAssessments.moduleId))
    .where(eq(gameAssessments.status, "published"))
    .orderBy(modules.moduleNumber);

  const gameStats = byInstructor
    ? await db
        .select({
          id: gameSessions.assessmentId,
          attempts: count(gameSessions.id),
          passed: sql<number>`count(*) filter (where ${gameSessions.passed})`,
        })
        .from(gameSessions)
        .innerJoin(studentProfiles, eq(studentProfiles.userId, gameSessions.userId))
        .where(and(countedAttempt, eq(studentProfiles.instructorId, instructorId)))
        .groupBy(gameSessions.assessmentId)
    : await db
        .select({
          id: gameSessions.assessmentId,
          attempts: count(gameSessions.id),
          passed: sql<number>`count(*) filter (where ${gameSessions.passed})`,
        })
        .from(gameSessions)
        .where(countedAttempt)
        .groupBy(gameSessions.assessmentId);
  const statsById = new Map(gameStats.map((g) => [g.id, g]));

  const arcadeRows = byInstructor
    ? await db.select({ game: gameScores.gameSlug, runs: count() })
        .from(gameScores)
        .innerJoin(studentProfiles, eq(studentProfiles.userId, gameScores.userId))
        .where(and(gte(gameScores.playedAt, weekAgo), eq(studentProfiles.instructorId, instructorId)))
        .groupBy(gameScores.gameSlug)
    : await db.select({ game: gameScores.gameSlug, runs: count() })
        .from(gameScores)
        .where(gte(gameScores.playedAt, weekAgo))
        .groupBy(gameScores.gameSlug);

  const levelRows = byInstructor
    ? await db.select({ level: gamification.level, n: count() })
        .from(gamification)
        .innerJoin(studentProfiles, eq(studentProfiles.userId, gamification.userId))
        .where(eq(studentProfiles.instructorId, instructorId))
        .groupBy(gamification.level)
        .orderBy(gamification.level)
    : await db.select({ level: gamification.level, n: count() })
        .from(gamification)
        .groupBy(gamification.level)
        .orderBy(gamification.level);

  const stalledRows = byInstructor
    ? await db.select({
          title: lessons.title,
          moduleNumber: modules.moduleNumber,
          stuck: count(lessonProgress.id),
        })
        .from(lessonProgress)
        .innerJoin(lessons, eq(lessons.id, lessonProgress.lessonId))
        .innerJoin(modules, eq(modules.id, lessons.moduleId))
        .innerJoin(studentProfiles, eq(studentProfiles.userId, lessonProgress.userId))
        .where(and(eq(lessonProgress.completed, false), eq(studentProfiles.instructorId, instructorId)))
        .groupBy(lessons.title, modules.moduleNumber)
        .orderBy(desc(count(lessonProgress.id)))
        .limit(5)
    : await db.select({
          title: lessons.title,
          moduleNumber: modules.moduleNumber,
          stuck: count(lessonProgress.id),
        })
        .from(lessonProgress)
        .innerJoin(lessons, eq(lessons.id, lessonProgress.lessonId))
        .innerJoin(modules, eq(modules.id, lessons.moduleId))
        .where(eq(lessonProgress.completed, false))
        .groupBy(lessons.title, modules.moduleNumber)
        .orderBy(desc(count(lessonProgress.id)))
        .limit(5);

  const topRows = byInstructor
    ? await db.select({
          name: users.fullName,
          section: sections.name,
          points: studentProfiles.totalPoints,
          level: gamification.level,
        })
        .from(studentProfiles)
        .innerJoin(users, eq(users.id, studentProfiles.userId))
        .innerJoin(sections, eq(sections.id, studentProfiles.sectionId))
        .leftJoin(gamification, eq(gamification.userId, studentProfiles.userId))
        .where(and(eq(users.status, "active"), eq(studentProfiles.instructorId, instructorId)))
        .orderBy(desc(studentProfiles.totalPoints))
        .limit(5)
    : await db.select({
          name: users.fullName,
          section: sections.name,
          points: studentProfiles.totalPoints,
          level: gamification.level,
        })
        .from(studentProfiles)
        .innerJoin(users, eq(users.id, studentProfiles.userId))
        .innerJoin(sections, eq(sections.id, studentProfiles.sectionId))
        .leftJoin(gamification, eq(gamification.userId, studentProfiles.userId))
        .where(eq(users.status, "active"))
        .orderBy(desc(studentProfiles.totalPoints))
        .limit(5);

  return {
    kpis: {
      students,
      modules: Number(moduleCountRows[0]?.n ?? 0),
      attempts,
      passRate: attempts ? Math.round((passes / attempts) * 100) : 0,
      arcadeRuns: arcadeRows.reduce((n, r) => n + Number(r.runs), 0),
    },
    funnel: moduleRows.map((m) => ({
      label: `M${m.moduleNumber}`,
      title: m.title,
      value: students ? Math.round((Number(m.done) / students) * 100) : 0,
    })),
    gameRates: gameList.map((g) => {
      const st = statsById.get(g.id);
      const total = Number(st?.attempts ?? 0);
      const passed = Number(st?.passed ?? 0);
      return {
        label: `M${g.moduleNumber}`,
        title: g.title,
        attempts: total,
        value: total ? Math.round((passed / total) * 100) : 0,
      };
    }),
    arcade: arcadeRows.map((r) => ({ label: r.game, value: Number(r.runs) })),
    levels: levelRows.map((r) => ({ label: `Lv ${r.level}`, value: Number(r.n) })),
    stalled: stalledRows.map((s) => ({ ...s, stuck: Number(s.stuck) })),
    topStudents: topRows,
  };
}
