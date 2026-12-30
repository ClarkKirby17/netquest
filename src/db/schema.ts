import {
  pgTable, serial, integer, varchar, text, boolean, timestamp, date,
  pgEnum, uniqueIndex, index, jsonb, uuid, smallint,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/* ─────────────────────────── enums ─────────────────────────── */

export const roleEnum = pgEnum("role", ["student", "instructor", "admin", "superadmin"]);
export const accountStatusEnum = pgEnum("account_status", ["pending", "active", "inactive", "rejected"]);
export const difficultyEnum = pgEnum("difficulty", ["easy", "medium", "hard"]);
export const questionTypeEnum = pgEnum("question_type", ["multiple_choice", "true_false"]);
export const gameSlugEnum = pgEnum("game_slug", ["door", "packet-run", "net-cli"]);

/* ───────────────────── identity & enrolment ────────────────────
   v1 stored each role in its own table, so login had to walk four
   tables and "is this email taken" meant querying six. One users
   table with a role enum fixes both.                              */

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    email: varchar("email", { length: 190 }).notNull(),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    fullName: varchar("full_name", { length: 150 }).notNull(),
    role: roleEnum("role").notNull().default("student"),
    status: accountStatusEnum("status").notNull().default("pending"),
    emailVerifiedAt: timestamp("email_verified_at"),
    lastLoginAt: timestamp("last_login_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    emailIdx: uniqueIndex("users_email_idx").on(t.email),
    roleStatusIdx: index("users_role_status_idx").on(t.role, t.status),
  })
);

export const courses = pgTable("courses", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  code: varchar("code", { length: 20 }),
});

/* A section belongs to exactly one course. v1 left these unrelated,
   which let a CS student pick an IT section.                       */
export const sections = pgTable(
  "sections",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 50 }).notNull(),
    courseId: integer("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  },
  (t) => ({ courseIdx: index("sections_course_idx").on(t.courseId) })
);

/* Role-specific data lives beside the user, not inside it. */
export const studentProfiles = pgTable(
  "student_profiles",
  {
    userId: integer("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
    courseId: integer("course_id").notNull().references(() => courses.id),
    sectionId: integer("section_id").notNull().references(() => sections.id), // .unique() removed
    instructorId: integer("instructor_id").references(() => users.id, { onDelete: "set null" }),
    totalPoints: integer("total_points").notNull().default(0),
    badgeCount: integer("badge_count").notNull().default(0),
  },
  (t) => ({
    instructorIdx: index("sp_instructor_idx").on(t.instructorId),
    pointsIdx: index("sp_points_idx").on(t.totalPoints),
    sectionIdx: index("sp_section_idx").on(t.sectionId),
  })
);

export const instructorProfiles = pgTable("instructor_profiles", {
  userId: integer("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  courseId: integer("course_id").references(() => courses.id),
  sectionId: integer("section_id").notNull().unique().references(() => sections.id), // FK added
});

/* ─────────────────────────── learning ─────────────────────────── */

export const modules = pgTable(
  "modules",
  {
    id: serial("id").primaryKey(),
    moduleNumber: integer("module_number").notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    description: text("description").notNull().default(""),
    coverImage: varchar("cover_image", { length: 255 }),
    isPublished: boolean("is_published").notNull().default(false),
    authorId: integer("author_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({ orderIdx: index("modules_order_idx").on(t.moduleNumber) })
);

export const lessons = pgTable(
  "lessons",
  {
    id: serial("id").primaryKey(),
    moduleId: integer("module_id").notNull().references(() => modules.id, { onDelete: "cascade" }),
    lessonOrder: integer("lesson_order").notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    imagePath: varchar("image_path", { length: 255 }),
    /* Page breaks are authored as a line containing [[page]] */
    contentHtml: text("content_html").notNull().default(""),
  },
  (t) => ({ moduleIdx: index("lessons_module_idx").on(t.moduleId, t.lessonOrder) })
);

export const lessonProgress = pgTable(
  "lesson_progress",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    lessonId: integer("lesson_id").notNull().references(() => lessons.id, { onDelete: "cascade" }),
    furthestPage: integer("furthest_page").notNull().default(0),
    /* "Every requirement met": reading, plus the lesson's game assessment
       when one is published. Lessons completed before games existed stay
       completed (grandfathered). */
    completed: boolean("completed").notNull().default(false),
    completedAt: timestamp("completed_at"),
    /* When the last page was read. Set independently of `completed`. */
    readCompletedAt: timestamp("read_completed_at"),
  },
  (t) => ({ uq: uniqueIndex("lp_user_lesson_idx").on(t.userId, t.lessonId) })
);

export const moduleProgress = pgTable(
  "module_progress",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    moduleId: integer("module_id").notNull().references(() => modules.id, { onDelete: "cascade" }),
    completed: boolean("completed").notNull().default(false),
    completedAt: timestamp("completed_at"),
    /* guards double-awarding on re-entry */
    pointsAwarded: boolean("points_awarded").notNull().default(false),
  },
  (t) => ({ uq: uniqueIndex("mp_user_module_idx").on(t.userId, t.moduleId) })
);

/* ────────────────────────── assessment ─────────────────────────
   v1 had no quiz system at all. Added here.                       */

/* One quiz per module PER INSTRUCTOR. instructorId null = the admin's
   default, used as a template professors can copy and as the fallback
   students take when their own professor hasn't written one. */
export const quizzes = pgTable(
  "quizzes",
  {
    id: serial("id").primaryKey(),
    moduleId: integer("module_id").notNull().references(() => modules.id, { onDelete: "cascade" }),
    instructorId: integer("instructor_id").references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 160 }).notNull(),
    passingScore: integer("passing_score").notNull().default(70),
    maxAttempts: integer("max_attempts").notNull().default(0), // 0 = unlimited
    cooldownMinutes: integer("cooldown_minutes").notNull().default(0),
    isPublished: boolean("is_published").notNull().default(false),
  },
  (t) => ({
    uq: uniqueIndex("quizzes_module_instructor_idx").on(t.moduleId, t.instructorId),
    moduleIdx: index("quizzes_module_idx").on(t.moduleId),
  })
);

export const quizQuestions = pgTable(
  "quiz_questions",
  {
    id: serial("id").primaryKey(),
    quizId: integer("quiz_id").notNull().references(() => quizzes.id, { onDelete: "cascade" }),
    type: questionTypeEnum("type").notNull().default("multiple_choice"),
    question: text("question").notNull(),
    optionA: varchar("option_a", { length: 255 }).notNull(),
    optionB: varchar("option_b", { length: 255 }).notNull(),
    optionC: varchar("option_c", { length: 255 }),
    optionD: varchar("option_d", { length: 255 }),
    correctOption: varchar("correct_option", { length: 1 }).notNull(),
    explanation: text("explanation").notNull().default(""),
    imagePath: varchar("image_path", { length: 255 }),
    points: integer("points").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => ({ quizIdx: index("qq_quiz_idx").on(t.quizId) })
);

export const quizAttempts = pgTable(
  "quiz_attempts",
  {
    id: serial("id").primaryKey(),
    quizId: integer("quiz_id").notNull().references(() => quizzes.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    attemptNumber: integer("attempt_number").notNull().default(1),
    score: integer("score").notNull().default(0),
    maxScore: integer("max_score").notNull().default(0),
    percent: integer("percent").notNull().default(0),
    passed: boolean("passed").notNull().default(false),
    answers: jsonb("answers").$type<Record<string, string>>(),
    submittedAt: timestamp("submitted_at").notNull().defaultNow(),
  },
  (t) => ({ userQuizIdx: index("qa_user_quiz_idx").on(t.userId, t.quizId) })
);

/* ───────────────────────── gamification ───────────────────────── */

export const gamification = pgTable("gamification", {
  userId: integer("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  xp: integer("xp").notNull().default(0),
  level: integer("level").notNull().default(1),
  streakDays: integer("streak_days").notNull().default(0),
  bestStreak: integer("best_streak").notNull().default(0),
  lastActivityDate: date("last_activity_date"),
});

export const badges = pgTable("badges", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 50 }).notNull().unique(),
  name: varchar("name", { length: 100 }).notNull(),
  description: varchar("description", { length: 255 }).notNull(),
  icon: varchar("icon", { length: 50 }).notNull().default("award"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const userBadges = pgTable(
  "user_badges",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    badgeId: integer("badge_id").notNull().references(() => badges.id, { onDelete: "cascade" }),
    earnedAt: timestamp("earned_at").notNull().defaultNow(),
  },
  (t) => ({ uq: uniqueIndex("ub_user_badge_idx").on(t.userId, t.badgeId) })
);

/* Three games: door · packet-run · net-cli */
export const gameScores = pgTable(
  "game_scores",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    gameSlug: gameSlugEnum("game_slug").notNull(),
    difficulty: difficultyEnum("difficulty").notNull().default("easy"),
    score: integer("score").notNull().default(0),
    pointsEarned: integer("points_earned").notNull().default(0),
    playedAt: timestamp("played_at").notNull().defaultNow(),
  },
  (t) => ({ userGameIdx: index("gs_user_game_idx").on(t.userId, t.gameSlug, t.playedAt) })
);

/* Arcade question pool. instructorId null = global pool maintained by
   admin; a professor's own questions LAYER on top of it rather than
   replacing it, so an arcade is never empty. */
export const doorQuestions = pgTable(
  "door_questions",
  {
    id: serial("id").primaryKey(),
    instructorId: integer("instructor_id").references(() => users.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    optionA: varchar("option_a", { length: 255 }).notNull(),
    optionB: varchar("option_b", { length: 255 }).notNull(),
    optionC: varchar("option_c", { length: 255 }).notNull(),
    correctOption: varchar("correct_option", { length: 1 }).notNull(),
    explanation: text("explanation").notNull().default(""),
    difficulty: difficultyEnum("difficulty").notNull().default("easy"),
    active: boolean("active").notNull().default(true),
  },
  (t) => ({
    diffIdx: index("dq_difficulty_idx").on(t.difficulty, t.active),
    instructorIdx: index("dq_instructor_idx").on(t.instructorId),
  })
);


/* ─────────────────────── Net CLI missions ───────────────────────
   Objectives are declarative {kind, target} rows rather than stored
   code — the game has a small evaluator per kind, so professors can
   compose missions safely without anyone executing arbitrary logic. */

export const cliObjectiveKindEnum = pgEnum("cli_objective_kind", [
  "reach_priv",      // enter privileged EXEC
  "reach_conf",      // enter global config
  "hostname",        // value = required hostname
  "interface_ip",    // iface + value (ip) + value2 (mask)
  "interface_up",    // iface
  "interface_desc",  // iface + value
  "vty_password",    // value
  "vty_login",
  "banner",
  "saved",
  "dhcp_pool",       // value = pool name
  "static_route",    // value = "network mask", value2 = next hop
  "sub_interface",   // iface = e.g. GigabitEthernet0/0.10
  "port_speed",      // iface + value (10 / 100 / 1000 / auto)
  "ip_routing",
  "nat_overload",
  "trunk_port",      // iface
  "access_port",     // iface
  "vlan_assign",     // iface + value (vlan id)
  "vlan_create",     // value = vlan id
  "verify_port",
  "router_trunk",    // sub-interface + value (dot1q vlan id)
]);

export const cliMissions = pgTable(
  "cli_missions",
  {
    id: serial("id").primaryKey(),
    instructorId: integer("instructor_id").references(() => users.id, { onDelete: "cascade" }),
    difficulty: difficultyEnum("difficulty").notNull().default("easy"),
    title: varchar("title", { length: 160 }).notNull(),
    briefing: text("briefing").notNull().default(""),
    timeLimitSeconds: integer("time_limit_seconds").notNull().default(300),
    imagePath: varchar("image_path", { length: 255 }), // file name only
    active: boolean("active").notNull().default(true),
  },
  (t) => ({
    lookupIdx: index("cli_missions_lookup_idx").on(t.difficulty, t.active),
    instructorIdx: index("cli_missions_instructor_idx").on(t.instructorId),
  })
);

export const cliObjectives = pgTable(
  "cli_objectives",
  {
    id: serial("id").primaryKey(),
    missionId: integer("mission_id").notNull().references(() => cliMissions.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull().default(0),
    kind: cliObjectiveKindEnum("kind").notNull(),
    iface: varchar("iface", { length: 40 }),
    value: varchar("value", { length: 120 }),
    value2: varchar("value2", { length: 120 }),
  },
  (t) => ({ missionIdx: index("cli_objectives_mission_idx").on(t.missionId, t.sortOrder) })
);

export type CliMission = typeof cliMissions.$inferSelect;
export type CliObjective = typeof cliObjectives.$inferSelect;
export type CliObjectiveKind = (typeof cliObjectiveKindEnum.enumValues)[number];

/* ─────────────────────── game assessments ───────────────────────
   Graded Phaser games attached to lessons. Separate from the arcade
   (game_scores / door_questions / cli_*), which is untouched.

   Scores are computed only on the server from game_session_answers;
   the browser never sends a score. RLS is enabled with no policies:
   the app's server connection is unaffected, Supabase's public API
   gets nothing. Authorization lives in src/lib/game-assessments.   */

export const assessmentGameEnum = pgEnum("assessment_game", [
  "network-explorer",
  "packet-jumper",
  "subnet-maze",
  "firewall-defense",
  "router-racing",
  "door-challenge", // arcade only (sql/arcade-door-challenge.sql)
  "packet-run", // arcade only (sql/arcade-packet-run.sql)
  "net-cli", // a terminal (sql/arcade-net-cli.sql)
  "packet-invaders", // sql/arcade-packet-invaders.sql
  "botnet-boss", // sql/arcade-new-games.sql
  "bit-breaker", // sql/arcade-new-games.sql
  "signal-snake", // sql/arcade-new-games.sql
  "ping-pong", // sql/arcade-new-games.sql
  "packet-storm", // sql/arcade-new-games.sql
  "data-center-chase", // sql/arcade-new-games.sql (shown as "Data Center Heist")
  "mac-table-rush", // sql/mac-table-rush.sql (no questions: graded on play)
  "net-strike", // sql/module-games-v2-types.sql, then sql/module-01-swap.sql (Module 1)
  "console-quest", // sql/module-games-all.sql (Module 2)
  "stack-drop", // sql/module-games-all.sql (Module 3)
  "signal-racer", // sql/module-games-all.sql (Module 4)
  "bit-blaster", // sql/module-games-all.sql (Module 5)
  "cable-crew", // sql/module-games-all.sql (Module 4, replaces Signal Racer)
  "arp-bomber", // sql/module-games-all.sql (Module 6)
  "binary-dead", // sql/module-games-all.sql (Module 5, replaces Bit Blaster)
  "packet-courier", // sql/module-games-all.sql (Module 6, replaces Broadcast Bomber)
  "frame-hero", // sql/module-games-all.sql (Module 7 draft, replaced by Frame Forge)
  "frame-forge", // sql/module-games-all.sql (Module 7 draft, replaced by Frame Express)
  "night-shift", // sql/module-games-all.sql (Module 8)
  "net-defense", // sql/module-games-all.sql (Module 1, replaces Net Strike)
  "frame-express", // sql/module-games-all.sql (Module 7 draft, replaced by Collision Course)
  "collision-course", // sql/module-games-all.sql (Module 7)
  "switch-rush", // sql/module-games-all.sql (Module 9 draft, replaced by Frame Slicer)
  "hop-runner", // sql/module-games-all.sql (Module 10 draft, replaced by Route Architect)
  "route-architect", // sql/module-games-all.sql (Module 10)
  "frame-slicer", // sql/module-games-all.sql (Module 9)
]);
export const assessmentStatusEnum = pgEnum("assessment_status", ["draft", "published"]);
/* module = a module's final assessment; arcade = a standalone game on the
   Arcade games page (no module, plays for leaderboard points). */
export const gameAssessmentKindEnum = pgEnum("game_assessment_kind", ["module", "arcade"]);
export const gameQuestionTypeEnum = pgEnum("game_question_type", [
  "multiple_choice",
  "true_false",
  "matching",
  "ordering",
  "scenario",
  "route_selection",
  "decision",
]);
export const wrongAnswerPolicyEnum = pgEnum("wrong_answer_policy", ["move_on", "retry_with_penalty"]);
export const gameSessionStatusEnum = pgEnum("game_session_status", [
  "active",
  "completed",
  "interrupted",
  "abandoned",
  "expired",
]);
export const interruptionKindEnum = pgEnum("interruption_kind", [
  "fullscreen_exit",
  "visibility_hidden",
  "window_blur",
]);

/* One per MODULE. When published, it is the module's final assessment
   and replaces the module quiz for that module (modules without a
   published game keep their quiz). Deleting a module that has one is
   refused by the database (restrict); the admin delete action checks
   first and explains why. */
export const gameAssessments = pgTable(
  "game_assessments",
  {
    id: serial("id").primaryKey(),
    kind: gameAssessmentKindEnum("kind").notNull().default("module"),
    /* Set for module games, null for arcade games (sql/arcade-games.sql
       adds a CHECK for that). */
    moduleId: integer("module_id").references(() => modules.id, { onDelete: "restrict" }),
    /* Legacy from the per-lesson design (Phase 3). Always null now;
       kept so the change stayed additive. */
    lessonId: integer("lesson_id").references(() => lessons.id, { onDelete: "restrict" }),
    instructorId: integer("instructor_id").references(() => users.id, { onDelete: "cascade" }), // unused in v1
    game: assessmentGameEnum("game").notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    description: text("description").notNull().default(""),
    instructions: text("instructions").notNull().default(""),
    status: assessmentStatusEnum("status").notNull().default("draft"),
    passingScore: integer("passing_score").notNull().default(70), // percent
    maxAttempts: integer("max_attempts").notNull().default(0), // 0 = unlimited
    cooldownMinutes: integer("cooldown_minutes").notNull().default(0),
    timeLimitSeconds: integer("time_limit_seconds"), // null = no limit
    freeRestarts: integer("free_restarts").notNull().default(1), // 0–3
    wrongAnswerPolicy: wrongAnswerPolicyEnum("wrong_answer_policy").notNull().default("retry_with_penalty"),
    retryPenaltyPercent: integer("retry_penalty_percent").notNull().default(50),
    requireFullscreen: boolean("require_fullscreen").notNull().default(true),
    /* Per-game settings, validated with zod in lib/game-assessments/games.ts */
    settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),
    /* Arcade: leaderboard points for a 100% run (scaled by score), and an
       optional cover picture for the grid. */
    pointsPerRun: integer("points_per_run").notNull().default(50),
    /* Net CLI: one briefing per scenario (index 0 = scenario 1). Each run
       picks a random scenario; see lib/game-assessments/cli.ts. */
    cliBriefings: jsonb("cli_briefings").$type<string[]>(),
    /* Net CLI with levels: per scenario (index 0 = scenario 1) its level,
       topology name and briefing. The student picks level + topology. */
    /* A deleted scenario leaves null in its place, so scenario numbers never shift. */
    cliScenarios: jsonb("cli_scenarios").$type<({ level: string; title: string; briefing: string; topology?: string } | null)[]>(),
    /* Net CLI levels' time limit and points, set by admins (missing = the defaults in lib/cli-levels.ts). */
    cliLevels: jsonb("cli_levels").$type<Record<string, { minutes?: number; points?: number }>>(),
    /* Built in: the one arcade game per game type every student sees
       from the start (lib/game-assessments/starter.ts). Can't be deleted. */
    isBuiltin: boolean("is_builtin").notNull().default(false),
    coverUrl: varchar("cover_url", { length: 500 }),
    createdBy: integer("created_by").references(() => users.id, { onDelete: "set null" }),
    publishedAt: timestamp("published_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    moduleUq: uniqueIndex("ga_module_idx").on(t.moduleId),
    statusIdx: index("ga_status_idx").on(t.status),
    kindIdx: index("ga_kind_idx").on(t.kind, t.status),
    builtinUq: uniqueIndex("ga_builtin_game_idx").on(t.game).where(sql`is_builtin`),
  })
).enableRLS();

export const gameQuestions = pgTable(
  "game_questions",
  {
    id: serial("id").primaryKey(),
    assessmentId: integer("assessment_id")
      .notNull()
      .references(() => gameAssessments.id, { onDelete: "cascade" }),
    type: gameQuestionTypeEnum("type").notNull().default("multiple_choice"),
    prompt: text("prompt").notNull(),
    scenario: text("scenario"), // optional context: a routing table, a log line…
    explanation: text("explanation").notNull().default(""),
    imagePath: varchar("image_path", { length: 255 }),
    points: integer("points").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
    anchor: varchar("anchor", { length: 60 }), // game object key, e.g. "router-1"
    archivedAt: timestamp("archived_at"), // soft delete once answers exist
    /* Starter question on a built-in game; archived automatically when an
       admin adds a question of their own. */
    isStarter: boolean("is_starter").notNull().default(false),
  },
  (t) => ({ assessmentIdx: index("gq_assessment_idx").on(t.assessmentId, t.sortOrder) })
).enableRLS();

/* One shape for every question type:
   single-answer types → isCorrect; matching → side + pairKey;
   ordering → correctPosition. Answers are stored by choice id,
   so shuffled display order never affects grading. */
export const gameQuestionChoices = pgTable(
  "game_question_choices",
  {
    id: serial("id").primaryKey(),
    questionId: integer("question_id")
      .notNull()
      .references(() => gameQuestions.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    isCorrect: boolean("is_correct").notNull().default(false),
    side: varchar("side", { length: 5 }), // "left" | "right" (matching)
    pairKey: varchar("pair_key", { length: 40 }), // matching
    correctPosition: integer("correct_position"), // ordering
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => ({ questionIdx: index("gqc_question_idx").on(t.questionId, t.sortOrder) })
).enableRLS();

/* One play-through. The id is a random uuid because it travels to the
   browser. At most one live (non-preview) session per student per game. */
export const gameSessions = pgTable(
  "game_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    assessmentId: integer("assessment_id")
      .notNull()
      .references(() => gameAssessments.id, { onDelete: "restrict" }),
    attemptNumber: integer("attempt_number").notNull(),
    status: gameSessionStatusEnum("status").notNull().default("active"),
    isPreview: boolean("is_preview").notNull().default(false), // admin preview, never counted
    countsAsAttempt: boolean("counts_as_attempt").notNull().default(true),
    restartOf: uuid("restart_of"), // previous session in the same attempt
    questionIds: jsonb("question_ids").$type<number[]>().notNull(), // snapshot at start
    startedAt: timestamp("started_at").notNull().defaultNow(),
    lastActivityAt: timestamp("last_activity_at").notNull().defaultNow(),
    pausedAt: timestamp("paused_at"), // non-null = paused
    pausedMs: integer("paused_ms").notNull().default(0),
    expiresAt: timestamp("expires_at").notNull(),
    endedAt: timestamp("ended_at"),
    score: integer("score").notNull().default(0),
    maxScore: integer("max_score").notNull().default(0),
    percent: integer("percent").notNull().default(0),
    passed: boolean("passed").notNull().default(false),
    bonusXp: integer("bonus_xp").notNull().default(0), // never affects percent
    pointsAwarded: integer("points_awarded").notNull().default(0), // arcade leaderboard points
    /* Net CLI: the commands typed this session; the server replays them to grade. */
    cliLog: jsonb("cli_log").$type<string[]>(),
    /* Net CLI: the scenario this run got (null = the game has no scenarios). */
    cliVariant: smallint("cli_variant"),
  },
  (t) => ({
    oneActive: uniqueIndex("gsess_one_active_idx")
      .on(t.userId, t.assessmentId)
      .where(sql`status = 'active' AND is_preview = false`),
    userIdx: index("gsess_user_idx").on(t.userId, t.assessmentId, t.startedAt),
  })
).enableRLS();

/* Net CLI arcade games: the objectives the admin sets (the game has no
   questions). Graded against the device config the commands produce. */
export const gameCliObjectives = pgTable(
  "game_cli_objectives",
  {
    id: serial("id").primaryKey(),
    assessmentId: integer("assessment_id")
      .notNull()
      .references(() => gameAssessments.id, { onDelete: "cascade" }),
    kind: cliObjectiveKindEnum("kind").notNull(),
    iface: varchar("iface", { length: 40 }),
    value: varchar("value", { length: 120 }),
    value2: varchar("value2", { length: 120 }),
    sortOrder: integer("sort_order").notNull().default(0),
    /* 0 = part of every run; n > 0 = only in scenario n (one random
       scenario per run). */
    variant: smallint("variant").notNull().default(0),
    /* On the built-in game; removed when an admin adds an objective of their own. */
    isStarter: boolean("is_starter").notNull().default(false),
  },
  (t) => ({ assessmentIdx: index("gco_assessment_idx").on(t.assessmentId, t.sortOrder) })
).enableRLS();
export type GameCliObjective = typeof gameCliObjectives.$inferSelect;

export const gameSessionAnswers = pgTable(
  "game_session_answers",
  {
    id: serial("id").primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => gameSessions.id, { onDelete: "cascade" }),
    questionId: integer("question_id")
      .notNull()
      .references(() => gameQuestions.id, { onDelete: "restrict" }),
    tryNumber: integer("try_number").notNull().default(1),
    /* {choiceId} | {pairs: [[leftId, rightId]]} | {order: [ids]} */
    response: jsonb("response").notNull(),
    isCorrect: boolean("is_correct").notNull(),
    pointsAwarded: integer("points_awarded").notNull().default(0),
    answeredAt: timestamp("answered_at").notNull().defaultNow(),
  },
  (t) => ({
    uq: uniqueIndex("gsa_session_question_try_idx").on(t.sessionId, t.questionId, t.tryNumber),
  })
).enableRLS();

export const gameInterruptions = pgTable(
  "game_interruptions",
  {
    id: serial("id").primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => gameSessions.id, { onDelete: "cascade" }),
    kind: interruptionKindEnum("kind").notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at"),
    resolution: varchar("resolution", { length: 20 }), // resumed | restarted | abandoned
  },
  (t) => ({ sessionIdx: index("gi_session_idx").on(t.sessionId, t.occurredAt) })
).enableRLS();

/* Per-student summary of game_sessions, kept up to date by the server
   so lesson and module pages don't scan sessions. Rebuildable. */
export const gameAssessmentProgress = pgTable(
  "game_assessment_progress",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    assessmentId: integer("assessment_id")
      .notNull()
      .references(() => gameAssessments.id, { onDelete: "cascade" }),
    attemptsUsed: integer("attempts_used").notNull().default(0),
    bestPercent: integer("best_percent").notNull().default(0),
    passed: boolean("passed").notNull().default(false),
    passedAt: timestamp("passed_at"),
    lastSessionId: uuid("last_session_id"),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({ uq: uniqueIndex("gap_user_assessment_idx").on(t.userId, t.assessmentId) })
).enableRLS();


/* ─────────────────────────── platform ─────────────────────────── */

export const notifications = pgTable(
  "notifications",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 160 }).notNull(),
    body: text("body").notNull().default(""),
    link: varchar("link", { length: 255 }),
    isRead: boolean("is_read").notNull().default(false),
    /* When it shows up. Usually now; a "retry is open" notice is written
       ahead with the time the cooldown ends, and stays hidden until then. */
    createdAt: timestamp("created_at").notNull().defaultNow(),
    /* What it's about (registration, stuck, record, …), for the icon. */
    kind: varchar("kind", { length: 40 }).notNull().default("general"),
    /* One notice per key per person: repeated requests can't duplicate it,
       and grouped notices ("3 students …") update the same row. */
    dedupeKey: varchar("dedupe_key", { length: 160 }),
    /* The student it's about, so the bell can open their page. */
    subjectUserId: integer("subject_user_id").references(() => users.id, { onDelete: "set null" }),
    groupCount: integer("group_count").notNull().default(1),
  },
  (t) => ({
    userIdx: index("notif_user_idx").on(t.userId, t.isRead),
    dedupeIdx: uniqueIndex("notif_user_dedupe_idx").on(t.userId, t.dedupeKey),
  })
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    event: varchar("event", { length: 80 }).notNull(),
    userId: integer("user_id"),
    userRole: varchar("user_role", { length: 20 }),
    details: varchar("details", { length: 500 }),
    ipAddress: varchar("ip_address", { length: 45 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({ createdIdx: index("audit_created_idx").on(t.createdAt) })
);

export const appSettings = pgTable("app_settings", {
  key: varchar("key", { length: 80 }).primaryKey(),
  value: varchar("value", { length: 1000 }).notNull().default(""),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verificationCodes = pgTable(
  "verification_codes",
  {
    id: serial("id").primaryKey(),
    email: varchar("email", { length: 190 }).notNull(),
    codeHash: varchar("code_hash", { length: 255 }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at").notNull(),
    consumedAt: timestamp("consumed_at"),
  },
  (t) => ({ emailIdx: index("vc_email_idx").on(t.email) })
);

export const passwordResets = pgTable(
  "password_resets",
  {
    id: serial("id").primaryKey(),
    email: varchar("email", { length: 190 }).notNull(),
    tokenHash: varchar("token_hash", { length: 255 }).notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    usedAt: timestamp("used_at"),
  },
  (t) => ({ emailIdx: index("pr_email_idx").on(t.email) })
);

/* ──────────────────────────── types ──────────────────────────── */

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Module = typeof modules.$inferSelect;
export type Lesson = typeof lessons.$inferSelect;
export type Role = (typeof roleEnum.enumValues)[number];
export type GameSlug = (typeof gameSlugEnum.enumValues)[number];
export type Difficulty = (typeof difficultyEnum.enumValues)[number];
export type GameAssessment = typeof gameAssessments.$inferSelect;
/* Lesson mini quizzes ("checks"). The questions live inside the lesson's
   content (see lib/lesson-checks); this table only records each
   student's tries and when they got it right. */
export const lessonCheckResults = pgTable(
  "lesson_check_results",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    lessonId: integer("lesson_id").notNull().references(() => lessons.id, { onDelete: "cascade" }),
    checkKey: varchar("check_key", { length: 16 }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    passedAt: timestamp("passed_at"),
    lastAnswerAt: timestamp("last_answer_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    uq: uniqueIndex("lcr_user_lesson_key_idx").on(t.userId, t.lessonId, t.checkKey),
    lessonIdx: index("lcr_lesson_idx").on(t.lessonId),
  })
).enableRLS();

export type GameQuestion = typeof gameQuestions.$inferSelect;
export type GameQuestionChoice = typeof gameQuestionChoices.$inferSelect;
export type GameSession = typeof gameSessions.$inferSelect;
export type AssessmentGame = (typeof assessmentGameEnum.enumValues)[number];
export type GameQuestionType = (typeof gameQuestionTypeEnum.enumValues)[number];
export type GameAssessmentKind = (typeof gameAssessmentKindEnum.enumValues)[number];
