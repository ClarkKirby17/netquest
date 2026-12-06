# NetQuest Game-Based Assessments: Phase 2 Design

Status: proposal for review. Nothing here has been applied.
Date: 2026-12-05

---

## 0. Decisions this design is built on

| # | Decision |
|---|---|
| D1 | Login stays on Auth.js. Authorization is done in server code. New tables get RLS on with no policies (blocks Supabase's public API; the app's server connection is unaffected). |
| D2 | `lesson_progress.completed` now means "every requirement met". A new `read_completed_at` column records reading on its own. |
| D3 | Lessons already completed stay completed, even if a game is assigned later. |
| D4 | The game unlocks only after the lesson is fully read. |
| D5 | One game assessment per lesson (v1). |
| D6 | Authors: admin and superadmin. `instructor_id` exists but is unused in v1. |
| D7 | Deleting a lesson or module is blocked when its game has real student attempts. |
| D8 | Unpublishing a game recalculates completion for students who were waiting on it. |
| D9 | Questions appear as a React overlay on top of the paused Phaser canvas. |
| D10 | Wrong answer policy default: one retry of that question for 50% of its points (admin can switch to "move on"). |
| D11 | 1 free restart per attempt after a focus-loss interruption (admin can set 0–3). |
| D12 | Routes: `/games/<game>/<assessmentId>`, one folder per game. |
| D13 | Database changes via `drizzle-kit push --strict`, add-only, after a backup. |
| D14 | Existing arcade, module quizzes and their tables are not touched. |
| D15 | `vitest` is added for the grading and rules tests. |

---

## 1. How the pieces fit

```
Admin (/admin/game-assessments)          Student lesson page
  create / edit / questions / publish       GameAssessmentCard  ──Play──┐
            │                                                           ▼
            ▼                                        /games/<game>/<assessmentId>
  lib/game-assessments/admin.ts                       (no sidebar, full viewport)
            │                                           │
            ▼                                           ├─ useGameFocusGuard (fullscreen, focus)
     Postgres (new tables)  ◄── lib/game-assessments ◄──┤─ PhaserHost (one Phaser.Game)
                                 engine.ts (sessions,   │    └─ <game>/scenes/*
                                 grading, completion)   └─ QuestionOverlay, HUD, Results (React)
                                        │
                                        ▼
                         lib/learning.ts recomputeLessonCompletion
                         → refreshModuleCompletion (existing)
```

Key rule: Phaser only draws the world and reports "the player touched object X".
React asks the server for the question, the server grades the answer, and
Phaser is told "open the door" or "not yet". The browser never computes or
sends a score.

---

## 2. Database changes (exact proposal for `src/db/schema.ts`)

All additions. No existing column is renamed, retyped or dropped.

### 2.1 New enums

```ts
export const assessmentGameEnum = pgEnum("assessment_game", [
  "network-explorer", "packet-jumper", "subnet-maze", "firewall-defense", "router-racing",
]);
export const assessmentStatusEnum = pgEnum("assessment_status", ["draft", "published"]);
export const gameQuestionTypeEnum = pgEnum("game_question_type", [
  "multiple_choice", "true_false", "matching", "ordering",
  "scenario", "route_selection", "decision",
]);
export const wrongAnswerPolicyEnum = pgEnum("wrong_answer_policy", ["move_on", "retry_with_penalty"]);
export const gameSessionStatusEnum = pgEnum("game_session_status", [
  "active", "completed", "interrupted", "abandoned", "expired",
]);
export const interruptionKindEnum = pgEnum("interruption_kind", [
  "fullscreen_exit", "visibility_hidden", "window_blur",
]);
```

"Interactive object question" is not a type: any question can be attached to
an object through `anchor` (2.3).

### 2.2 `game_assessments`

```ts
export const gameAssessments = pgTable("game_assessments", {
  id: serial("id").primaryKey(),
  lessonId: integer("lesson_id").notNull()
    .references(() => lessons.id, { onDelete: "restrict" }),
  instructorId: integer("instructor_id").references(() => users.id, { onDelete: "cascade" }), // unused in v1
  game: assessmentGameEnum("game").notNull(),
  title: varchar("title", { length: 160 }).notNull(),
  description: text("description").notNull().default(""),
  instructions: text("instructions").notNull().default(""),
  status: assessmentStatusEnum("status").notNull().default("draft"),
  passingScore: integer("passing_score").notNull().default(70),          // percent
  maxAttempts: integer("max_attempts").notNull().default(0),              // 0 = unlimited
  cooldownMinutes: integer("cooldown_minutes").notNull().default(0),
  timeLimitSeconds: integer("time_limit_seconds"),                        // null = none
  freeRestarts: integer("free_restarts").notNull().default(1),            // 0–3
  wrongAnswerPolicy: wrongAnswerPolicyEnum("wrong_answer_policy").notNull().default("retry_with_penalty"),
  retryPenaltyPercent: integer("retry_penalty_percent").notNull().default(50),
  requireFullscreen: boolean("require_fullscreen").notNull().default(true),
  settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}), // per-game, zod-validated
  createdBy: integer("created_by").references(() => users.id, { onDelete: "set null" }),
  publishedAt: timestamp("published_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  lessonUq: uniqueIndex("ga_lesson_idx").on(t.lessonId),   // D5
  statusIdx: index("ga_status_idx").on(t.status),
})).enableRLS();
```

The module is not stored: it comes from the lesson, so the two can never disagree.

### 2.3 `game_questions`

```ts
export const gameQuestions = pgTable("game_questions", {
  id: serial("id").primaryKey(),
  assessmentId: integer("assessment_id").notNull()
    .references(() => gameAssessments.id, { onDelete: "cascade" }),
  type: gameQuestionTypeEnum("type").notNull().default("multiple_choice"),
  prompt: text("prompt").notNull(),
  scenario: text("scenario"),                       // optional context block (routing table, log line…)
  explanation: text("explanation").notNull().default(""),
  imagePath: varchar("image_path", { length: 255 }),
  points: integer("points").notNull().default(1),
  sortOrder: integer("sort_order").notNull().default(0),
  anchor: varchar("anchor", { length: 60 }),        // game object key, e.g. "router-1", "door-3"
  archivedAt: timestamp("archived_at"),             // soft delete once answers exist
}, (t) => ({
  assessmentIdx: index("gq_assessment_idx").on(t.assessmentId, t.sortOrder),
})).enableRLS();
```

### 2.4 `game_question_choices`

One structure covers every type:

| Type | How choices are used |
|---|---|
| multiple_choice, true_false, scenario, route_selection, decision | One or more rows, exactly one `is_correct` |
| matching | Rows with `side` = left/right; rows that belong together share `pair_key` |
| ordering | Each row has `correct_position` |

```ts
export const gameQuestionChoices = pgTable("game_question_choices", {
  id: serial("id").primaryKey(),
  questionId: integer("question_id").notNull()
    .references(() => gameQuestions.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  isCorrect: boolean("is_correct").notNull().default(false),
  side: varchar("side", { length: 5 }),             // "left" | "right" (matching only)
  pairKey: varchar("pair_key", { length: 40 }),     // matching only
  correctPosition: integer("correct_position"),     // ordering only
  sortOrder: integer("sort_order").notNull().default(0),
}, (t) => ({
  questionIdx: index("gqc_question_idx").on(t.questionId, t.sortOrder),
})).enableRLS();
```

Answers are recorded by choice id, so shuffled display order never affects grading.

### 2.5 `game_sessions` (a session is one play-through)

```ts
export const gameSessions = pgTable("game_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),      // unguessable; sent to the browser
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  assessmentId: integer("assessment_id").notNull()
    .references(() => gameAssessments.id, { onDelete: "restrict" }),
  attemptNumber: integer("attempt_number").notNull(),
  status: gameSessionStatusEnum("status").notNull().default("active"),
  isPreview: boolean("is_preview").notNull().default(false),     // admin preview, never counted
  countsAsAttempt: boolean("counts_as_attempt").notNull().default(true),
  restartOf: uuid("restart_of"),                                  // previous session in the same attempt
  questionIds: jsonb("question_ids").$type<number[]>().notNull(), // snapshot at start
  startedAt: timestamp("started_at").notNull().defaultNow(),
  lastActivityAt: timestamp("last_activity_at").notNull().defaultNow(),
  pausedAt: timestamp("paused_at"),                               // non-null = paused
  pausedMs: integer("paused_ms").notNull().default(0),
  expiresAt: timestamp("expires_at").notNull(),
  endedAt: timestamp("ended_at"),
  score: integer("score").notNull().default(0),
  maxScore: integer("max_score").notNull().default(0),
  percent: integer("percent").notNull().default(0),
  passed: boolean("passed").notNull().default(false),
  bonusXp: integer("bonus_xp").notNull().default(0),              // movement/collectibles; never affects percent
}, (t) => ({
  oneActive: uniqueIndex("gs_one_active_idx").on(t.userId, t.assessmentId)
    .where(sql`status = 'active' AND is_preview = false`),
  userIdx: index("gsess_user_idx").on(t.userId, t.assessmentId, t.startedAt),
})).enableRLS();
```

The partial unique index means a student can never have two live sessions
for the same game, even if they double-click Play or open two tabs.

### 2.6 `game_session_answers`

```ts
export const gameSessionAnswers = pgTable("game_session_answers", {
  id: serial("id").primaryKey(),
  sessionId: uuid("session_id").notNull().references(() => gameSessions.id, { onDelete: "cascade" }),
  questionId: integer("question_id").notNull().references(() => gameQuestions.id, { onDelete: "restrict" }),
  tryNumber: integer("try_number").notNull().default(1),
  response: jsonb("response").notNull(),   // {choiceId} | {pairs:[[l,r]]} | {order:[ids]}
  isCorrect: boolean("is_correct").notNull(),
  pointsAwarded: integer("points_awarded").notNull().default(0),
  answeredAt: timestamp("answered_at").notNull().defaultNow(),
}, (t) => ({
  uq: uniqueIndex("gsa_session_question_try_idx").on(t.sessionId, t.questionId, t.tryNumber),
})).enableRLS();
```

### 2.7 `game_interruptions`

```ts
export const gameInterruptions = pgTable("game_interruptions", {
  id: serial("id").primaryKey(),
  sessionId: uuid("session_id").notNull().references(() => gameSessions.id, { onDelete: "cascade" }),
  kind: interruptionKindEnum("kind").notNull(),
  occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at"),
  resolution: varchar("resolution", { length: 20 }),   // "resumed" | "restarted" | "abandoned"
}, (t) => ({
  sessionIdx: index("gi_session_idx").on(t.sessionId, t.occurredAt),
})).enableRLS();
```

### 2.8 `game_assessment_progress` (per student, kept up to date by the server)

```ts
export const gameAssessmentProgress = pgTable("game_assessment_progress", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  assessmentId: integer("assessment_id").notNull()
    .references(() => gameAssessments.id, { onDelete: "cascade" }),
  attemptsUsed: integer("attempts_used").notNull().default(0),
  bestPercent: integer("best_percent").notNull().default(0),
  passed: boolean("passed").notNull().default(false),
  passedAt: timestamp("passed_at"),
  lastSessionId: uuid("last_session_id"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  uq: uniqueIndex("gap_user_assessment_idx").on(t.userId, t.assessmentId),
})).enableRLS();
```

This is a summary of `game_sessions` so lesson and module pages don't have
to scan sessions. It can always be rebuilt from sessions.

### 2.9 Change to an existing table

```ts
// lesson_progress: one new nullable column
readCompletedAt: timestamp("read_completed_at"),
```

Backfill (one-off, safe to run more than once), `src/db/backfill-read-completed.ts`:

```sql
UPDATE lesson_progress
SET read_completed_at = completed_at
WHERE completed = true AND read_completed_at IS NULL;
```

Run it once after the push, and once more after the new code is deployed, to
catch students who finished a lesson in between.

### 2.10 RLS note

`drizzle-orm` 0.38 supports `.enableRLS()` on tables. If `drizzle-kit push`
in your installed version does not emit the `ENABLE ROW LEVEL SECURITY`
statements, Phase 3 includes a small SQL file to run once in the Supabase
SQL editor instead. Either way: no policies, so Supabase's public API
(anon key) gets nothing, and the app's server connection works as before.

### 2.11 Push procedure (D13)

1. Take a backup (Supabase dashboard → Database → Backups, or `pg_dump`).
2. `npx drizzle-kit push --strict --verbose`
3. Read every statement before confirming. Expected: only `CREATE TYPE`,
   `CREATE TABLE`, `CREATE INDEX`, `ALTER TABLE … ADD COLUMN`, `ALTER TABLE … ENABLE ROW LEVEL SECURITY`.
4. If you see any `DROP`, `RENAME`, `ALTER COLUMN … TYPE`, or a "data loss"
   prompt, answer no and send me the output. That would mean the live
   database has drifted from `schema.ts`, and we fix that first.
5. Run the backfill script.

---

## 3. Per-game settings

Stored in `game_assessments.settings`, validated with zod in
`src/lib/game-assessments/games.ts`. That file has no Phaser import, so the
admin form, the server and the games all share one definition.

| Game | Settings | Anchor slots (where questions attach) |
|---|---|---|
| Network Explorer | map: lab / office / datacenter · required interactions · move speed | Devices on the map: `router-1`, `switch-1`, `server-1`, `pc-1…`, `ap-1`, `firewall-1`, `modem-1` |
| Packet Jumper | level · lives · move speed · collectibles on/off | `checkpoint-1…n`, `collectible-1…n` |
| Subnet Maze | maze size (small/medium/large) · keys required | `door-1…n`, `key-1…n` |
| Firewall Defense | waves · threat speed (slow/normal) | `threat-1…n`, `rule-choice-1…n` |
| Router Racing | track · vehicle speed | `intersection-1…n`, `checkpoint-1…n` |

The question editor shows the anchor slots for the chosen game and map.
A question with no anchor is placed in the next free slot automatically.

**Fairness rules built into every game:**
- Falling, crashing, being hit or losing all lives never ends the assessment.
  The player respawns at the last checkpoint. Lives and time only affect `bonus_xp`.
- The game world freezes while a question is open. Threats stop, cars stop.
- The pass mark is based only on question points.
- No information is shown by colour alone: correct/incorrect also gets an icon and text.

---

## 4. Server design

### 4.1 Where the code lives

```
src/lib/game-assessments/
  games.ts         game catalogue: names, settings schemas, anchor slots (no Phaser)
  admin.ts         create / update / publish / unpublish / delete-guard, questions CRUD
  access.ts        gameStateFor(userId, assessment): the status shown to students
  engine.ts        sessions: start, openQuestion, answer, pause/resume, restart, finish, expire
  grading.ts       pure functions, no database: gradeResponse(), scoreSession()
  completion.ts    recomputeLessonCompletion(), onAssessmentUnpublished()
  validators.ts    zod schemas for every action input
src/app/games/actions.ts         "use server" wrappers the game page calls
src/app/(app)/admin/game-assessments/actions.ts   "use server" wrappers for the admin pages
```

This follows the project's existing pattern: logic in `src/lib/*`, thin
`"use server"` files next to the pages, `requireRole` in every action.

### 4.2 Student status (`access.ts`)

| Status | When |
|---|---|
| Locked | Lesson not reachable (`readerContext` is null) or lesson not fully read (D4) |
| Not Started | Available, no sessions yet |
| Available | Can start a new attempt |
| In Progress | An active session exists |
| Interrupted | Latest session was interrupted and not yet restarted |
| Passed | Any counted session passed |
| Failed | Attempts used up without a pass |
| Cooldown | Waiting `cooldown_minutes` after the last attempt |

### 4.3 Session actions

Every action first checks: signed-in student (or admin for preview); the
session belongs to this user; status is `active`; not expired; not paused;
the assessment is published (unless preview); the question is in the
session's `question_ids` snapshot.

| Action | Returns | Notes |
|---|---|---|
| `startSession(assessmentId)` | session id, settings, anchor list (question id, anchor, points), time limit, attempt number | Runs the status check. Inside one transaction: checks attempts and cooldown, inserts the session. The unique index stops duplicates. If an active session exists, returns that one instead. |
| `openQuestion(sessionId, questionId)` | prompt, scenario, image, shuffled choices (ids and labels only) | Never includes `is_correct`, `pair_key` or `correct_position`. |
| `answerQuestion(sessionId, questionId, response)` | correct yes/no, points, explanation, may retry, progress | Graded on the server and stored straight away. The correct answer is revealed only when no tries are left. Rejected if the question is already finished. |
| `pauseSession(sessionId, kind)` | — | Sets `paused_at`, logs one interruption. Ignored if already paused (no duplicate records). |
| `resumeSession(sessionId)` | remaining time | Only after a fullscreen exit. Adds the paused time to `paused_ms`. |
| `restartSession(sessionId)` | new session or "no attempts left" | See 4.4. |
| `finishSession(sessionId)` | results | `UPDATE … WHERE id = $1 AND status = 'active' RETURNING`. Only one request can win, so repeated submits can't grade twice. |

**Timer.** The server is the clock: time used = now − started − paused time.
The time limit is checked on every answer and on finish (with a 5-second grace).
By default there is no time limit.

**Expiry.** `expires_at` = start + time limit + 30 minutes, or start + 3 hours
when there's no limit. An expired session with answers is graded on what was
answered and counts as an attempt. With no answers it doesn't count.

### 4.4 Interruptions and restarts

| Event | What the student sees | Server |
|---|---|---|
| Leaves fullscreen | "Please play in full screen" → **Return to Game** | `pauseSession(fullscreen_exit)`. Resumes the same session once fullscreen comes back. |
| Switches tab, Alt+Tab, minimises | "Please try again" → **Restart Game** (with a confirm step) | `pauseSession(visibility_hidden or window_blur)`, then `restartSession`. |

`restartSession`:
1. The old session becomes `interrupted` (its answers stay on record).
2. If restarts used in this attempt < `free_restarts`: the old session gets
   `counts_as_attempt = false`, and a new session starts with the **same**
   attempt number.
3. Otherwise the old session becomes `abandoned` and counts as an attempt
   (it is not graded as a fail). A new session starts only if attempts remain.

Leaving fullscreen alone never uses up an attempt. A student is never marked
failed just because of an interruption.

### 4.5 Grading (`grading.ts`, pure)

- Single-answer types: correct when the chosen choice id is the correct one.
- Matching: correct only when every pair matches (v1 has no partial credit).
- Ordering: correct only when the whole order is right.
- First try correct = full points. Second try correct = points × (100 − penalty)%.
- Session score = sum of the best points per question. Max = sum of points of
  the snapshot questions. Unanswered = 0.
- percent = round(score / max × 100). Passed = percent ≥ passing score.

These pure functions get the `vitest` tests.

### 4.6 Lesson completion (`completion.ts`)

```
recomputeLessonCompletion(userId, lessonId):
  already completed?                   → done (D3: never flips back)
  read_completed_at is null?           → not complete
  published game for this lesson?
      and not passed?                  → not complete
  otherwise: set completed = true, completed_at = now
             onLessonCompleted(userId)              (existing, fires once)
             refreshModuleCompletion(userId, moduleId)  (existing)
```

Called from three places:
1. `completePage()` on the last page: it sets `read_completed_at` instead of
   `completed`, then calls this.
2. `finishSession()` when a session passes.
3. `onAssessmentUnpublished()` (D8): for every student with
   `read_completed_at` set and `completed = false` on that lesson.

The module quiz needs no change. It already waits for all lessons in the module.

### 4.7 Delete guard (D7)

- `deleteLesson`: if the lesson's game has any non-preview session → stop and
  show "This lesson has a game assessment with student attempts and can't be
  deleted." Otherwise delete the game assessment (and its questions) first,
  then the lesson.
- `deleteModule`: same check across all its lessons before deleting.
- Game assessment delete: blocked when it has non-preview sessions; offer
  Unpublish instead.
- Question delete on an assessment with answers → soft delete (`archived_at`).
- Both actions currently return nothing on failure. They'll redirect with
  `?error=…` and the module page will show it.
- The database backs this up: `restrict` foreign keys make a mistaken delete fail.

### 4.8 Security checklist

| Threat | Stopped by |
|---|---|
| Change score or pass status | Score is computed only on the server from stored answers |
| See other students' attempts | Every query filters by the signed-in user's id |
| Unpublished or unassigned game | Status check on start and on every action |
| Skip lesson requirements | `readerContext` + `read_completed_at` checked on start |
| Reuse an expired session | Status and `expires_at` checked on every action |
| Submit the same session twice | Atomic `finishSession` + unique index on answers |
| Extra attempts via restart | Restart rules in 4.4; attempts counted from sessions |
| Read the answer key | Choices sent without correctness data |
| Direct database access via Supabase API | RLS on, no policies |
| Answer spam | Each question accepts at most 2 tries; per-session action rate limit |

---

## 5. Browser design

### 5.1 Routes and layouts

```
src/app/games/layout.tsx                         signed-in check, full-viewport shell, no sidebar
src/app/games/network-explorer/[assessmentId]/page.tsx
src/app/games/packet-jumper/[assessmentId]/page.tsx
src/app/games/subnet-maze/[assessmentId]/page.tsx
src/app/games/firewall-defense/[assessmentId]/page.tsx
src/app/games/router-racing/[assessmentId]/page.tsx
```

Each page is a small server component: check access, load public info,
check that the assessment's game matches the folder (otherwise redirect to
the right one), then render `<GameRunner game="…">`. Admin preview uses
`?preview=1` and only works for admin or superadmin.

Middleware: add `"/games/:path*"` to the matcher in `src/middleware.ts`,
and add a `/games` rule in `src/auth.config.ts`: any signed-in user passes;
the page itself checks the role.

### 5.2 Components

```
src/components/games/
  GameRunner.tsx          flow: intro → fullscreen → play → results; owns the session id
  PhaserHost.tsx          client-only; dynamic import("phaser"); one Phaser.Game per mount;
                          destroy(true) on unmount; safe under React StrictMode double-mount
  useGameFocusGuard.ts    the only fullscreen/focus monitor (5.3)
  bridge.ts               typed events between React and Phaser
  overlays/
    QuestionOverlay.tsx   all question types; keyboard and touch; large tap targets
    FullscreenOverlay.tsx "Please play in full screen" / Return to Game
    InterruptOverlay.tsx  "Please try again" / Restart Game + confirm
    PauseMenu.tsx  Hud.tsx  ResultsScreen.tsx  IntroScreen.tsx
  controls/
    TouchControls.tsx     joystick + action buttons (shown on touch devices only)
src/games/
  core/   BaseAssessmentScene.ts (pause, resume, input on/off, anchor → object),
          PreloadScene.ts, joystick.ts, palette.ts (NetQuest colours)
  network-explorer/  index.ts (scene list) · scenes/ · maps/
  packet-jumper/     index.ts · scenes/ · levels/
  subnet-maze/       index.ts · scenes/ · mazes/
  firewall-defense/  index.ts · scenes/ · waves/
  router-racing/     index.ts · scenes/ · tracks/
public/games/<game>/  sprites, tilesets (CC0), sounds
```

`GameRunner` loads only its own game's folder (`import("@/games/subnet-maze")`),
so a student never downloads the other four games.

### 5.3 `useGameFocusGuard`

```ts
useGameFocusGuard({
  active: boolean,                 // true only while playing
  requireFullscreen: boolean,
  target: RefObject<HTMLElement>,  // element made fullscreen
  onPause(kind), onResume(), onInterrupt(kind),
}) → { state, requestFullscreen(), fullscreenSupported }
```

States: `idle → entering → playing → paused_fullscreen | interrupted`.

- Listens to `fullscreenchange`, `visibilitychange`, `blur` and `focus`;
  removes them all on unmount.
- Events while `entering` (the browser's own fullscreen transition) are ignored.
- Once paused or interrupted, further events are ignored → one record per episode.
- Leaving fullscreen together with losing focus within 500 ms (common with
  Alt+Tab) counts as one focus-loss interruption.
- Fullscreen only resumes after `document.fullscreenElement` is really set.
- No Fullscreen API (e.g. iPhone Safari) or the admin turned it off: a
  full-viewport "focus mode" with only the focus checks. That's the
  accessible alternative.

On pause, `GameRunner` calls `game.scene.pause()`, turns off input, freezes
the HUD timer, and calls `pauseSession` once.

### 5.4 Admin pages

```
src/app/(app)/admin/game-assessments/page.tsx          list (all columns from the brief), filters
src/app/(app)/admin/game-assessments/new/page.tsx      module → lesson → game → details
src/app/(app)/admin/game-assessments/[id]/page.tsx     tabs: Details · Settings · Questions · Preview
src/app/(app)/admin/game-assessments/actions.ts
src/components/game-assessments/
  AssessmentForm.tsx  GameSettingsForm.tsx (fields per game from games.ts)
  QuestionBuilder.tsx  ChoiceEditor.tsx (changes by question type)  AnchorPicker.tsx
  PublishBar.tsx
```

Publishing requires at least one question, every question has a valid
answer, and passing score is 1–100. The lesson picker only offers lessons
without a game (D5). The page reuses `Card`, `PageHead`, `Table`, `Pill`,
`Button` from `components/ui`.

### 5.5 Student pages

- `src/components/game-assessments/GameAssessmentCard.tsx`: title, thumbnail,
  description, instructions, pass mark, best score, attempts, status, Play.
- Shown at the end of the lesson in `Reader.tsx`, and as a status pill on the
  lesson row in `student/modules/[id]/page.tsx`.
- Reader's "lesson complete" message changes to "Reading done, now pass the game"
  when a game is still required.

---

## 6. Files

### Created (Phases 3–7)
- `src/lib/game-assessments/*` (7 files, 4.1)
- `src/app/games/**` (layout, 5 pages, actions)
- `src/app/(app)/admin/game-assessments/**` (3 pages, actions)
- `src/components/games/**`, `src/components/game-assessments/**`
- `src/games/**`, `public/games/**`
- `src/db/backfill-read-completed.ts`
- `vitest.config.ts`, `src/lib/game-assessments/__tests__/*`

### Modified (each change kept small)
| File | Change |
|---|---|
| `src/db/schema.ts` | Section 2 additions |
| `src/lib/learning.ts` | `completePage` sets `readCompletedAt`, calls `recomputeLessonCompletion` |
| `src/app/(app)/admin/actions.ts` | Delete guard in `deleteLesson`, `deleteModule` |
| `src/app/(app)/admin/modules/[id]/page.tsx` | Show the delete error |
| `src/app/(app)/student/lessons/[id]/page.tsx`, `Reader.tsx` | Game card, message |
| `src/app/(app)/student/modules/[id]/page.tsx` | Game status pill |
| `src/middleware.ts`, `src/auth.config.ts` | `/games` route |
| `src/lib/nav.ts` | Admin "Game Assessments" item |
| `src/db/reset.ts` | New table names in the wipe list |
| `package.json` | Add `phaser` (Phase 4), `vitest` + `test` script |

### Not touched
Arcade (`/student/arcade`, `lib/arcade.ts`, `components/arcade/*`), module
quizzes (`lib/quiz.ts`, quiz pages), auth flow, reports, root-level
duplicate `middleware.ts` / `auth.ts` / `auth.config.ts`.

---

## 7. Phase plan from here

| Phase | Delivers | You test |
|---|---|---|
| 3 | Schema push + backfill, completion rule, delete guard, admin list/create/edit, question builder, publish, preview stub | Create, edit, publish an assessment; existing lessons and quizzes still behave |
| 4 | Phaser install, `PhaserHost`, `GameRunner`, focus guard, overlays, touch controls, session start/pause/restart | Fullscreen exit, tab switch, restart, no duplicate Phaser instances |
| 5 | Network Explorer complete | Full play-through with real questions |
| 6 | Grading, attempts, expiry, progress, lesson unlock, module integration, vitest | Pass, fail, attempt limit, tampering attempts |
| 7 | Packet Jumper, Subnet Maze, Firewall Defense, Router Racing | Each game end to end |
| 8 | Full test pass from the brief, mobile, cleanup | The Phase 8 checklist |

Note: Phase 3 includes the completion rule and delete guard (instead of
Phase 6) because the schema change and `completePage` must ship together,
or reading a lesson would stop marking it complete correctly.

---

## 8. Addendum (2026-12-05): Quick Mission launch and lesson-end transitions

Requested after the Phase 2 review. Built in **Phase 4** (it needs `GameRunner`)
and tested end to end with Network Explorer in **Phase 5**. A wider polish
pass on lesson animations happens in **Phase 8**.

### When it triggers
All must be true, checked in this order:
1. The student is on the **last page** of the lesson in `Reader.tsx`.
2. The existing bottom sentinel is visible **and** the existing minimum time on the page has passed.
3. The server has confirmed the read (`markPageRead` returned `lessonCompleted`/read done).
4. The lesson has a published game whose status is Not Started, Available or Interrupted.
   (Passed, Failed, Cooldown or Locked → no countdown; a normal completion card instead.)

A `useRef` flag makes it fire **once per page visit**; more scroll events do nothing.
A lesson without a game gets a lighter "Lesson complete" animation, no countdown.

### Sequence
1. Screen dims; "READY FOR QUICK MISSION?" scales and fades in (≈1 s).
2. 3 → 2 → 1 → GO! (≈1 s each), with short beeps from the existing `useArcadeSound`.
3. At GO the app navigates to `/games/<game>/<id>?autostart=1` and the game starts immediately. No Start button.
4. A small **Cancel** button stays visible during the countdown, and Esc cancels too.
   Without it, a student who scrolls to the end just to check something gets pulled into a graded attempt.

### Fullscreen and the countdown
Browsers only allow fullscreen right after a click, tap or key press. Scrolling with a
mouse wheel or trackpad doesn't count, and the permission lapses after a few seconds.
So entering fullscreen automatically at GO will often be refused. The plan:
- The game loads and starts at GO with no button.
- Fullscreen is requested on the student's **first key press or tap in the game** (their first move),
  which the browser accepts. The assessment timer starts at that moment.
- If the countdown was started by a tap or key, fullscreen is requested right away.
- If fullscreen is unsupported (iPhone Safari), the focus-mode fallback from 5.3 applies.

### Implementation
- `src/components/lessons/QuickMissionTransition.tsx`: overlay, CSS keyframes only, no new dependencies, no video.
- Keyframes added to `src/app/globals.css` using existing colour tokens.
- `prefers-reduced-motion`: plain fade and no scaling. The countdown still runs.
- The overlay is unmounted before the game loads, so it costs the game nothing.
- `Reader.tsx` gets the trigger. `GameRunner` reads `autostart=1`.
- `src/app/(app)/student/lessons/[id]/page.tsx` passes the lesson's game status to the reader.

### Existing content (modules 1–15)
Lessons already completed stay completed (D3). Lessons without a game work exactly as now.
Assigning a game to an existing lesson affects only students who haven't completed it yet.


---

## 9. Addendum (2026-12-06): phase order change

The session engine (start/resume, questions, answer grading, pause/resume, restart,
finish, expiry, progress, lesson completion on pass) was built in **Phase 4** instead
of Phase 6, because nothing in Phase 4 could be tested without it. Phase 6 is now:
hardening, vitest for `grading.ts` and the restart/attempt rules, XP/badges for
passing games (`bonus_xp`), and the full security test pass.

Until a game's real scenes ship, `src/games/registry.ts` points it at a foundation
test scene (`src/games/sandbox`): one glowing object per question. It's only reachable
through admin Preview, because publishing stays off until `GAMES[game].playable` is true.


---

## 10. Addendum (2026-12-06): one game per module, quizzes removed

Decided by the user during Phase 5. This supersedes D2, D4, D5, D7, D8 and section 4.6
where they conflict.

- `game_assessments.module_id` (NOT NULL, FK restrict, unique) replaces `lesson_id`
  (kept nullable and always null, so the change stayed additive). Migration:
  `sql/game-assessments-per-module.sql`.
- Progression: lessons in order → every lesson complete → the module's game unlocks →
  passing it completes the module → next module unlocks. One rule,
  `finalAssessments()` in `lib/learning.ts`, used by the module list, the reader's
  unlock check and the completion check.
- Lesson completion is back to "read to the end" (`readCompletedAt` still recorded).
- Module quizzes are gone from the website (routes, nav, editors, progression). Their
  tables and past attempts remain in the database untouched.
- Grandfathering: a module completed before its game was added stays complete.
- Student UI: the game card sits on the module page and at the end of the module's
  last lesson. Quick Mission fires on the read that completes the module's last lesson.
- Admin: the create/edit form picks a module (one game each). Only module deletes are
  guarded; lessons can always be deleted.


---

## 11. Addendum (2026-12-06): Phase 7, the four remaining games

Shared: every game extends `BaseAssessmentScene`, draws its art in code with
`core/art.ts` helpers, and lays out its level with a seeded generator (same
questions → same level, so a resumed session sees the same world). A wrong final
answer never traps the player: doors open, gates lift, threats resolve, cars move
on; only the score reflects it.

| Game | Ends when | Where questions sit | Movement / challenge | Never fails because of… |
|---|---|---|---|---|
| Network Explorer | all answered (or "devices to complete" + Finish) | devices | walk, collide | (no hazards) |
| Packet Jumper | reaching the destination host | checkpoint gates (required), data coins (optional) | run, jump, pits, collision blobs | falls / hits: respawn at last checkpoint; lives refill |
| Subnet Maze | reaching the exit | doors on the route (required), keys (exit needs N) | walk a generated maze | (no hazards) |
| Firewall Defense | all answered | threats (auto at the wall, or inspect early), rule decisions between waves | scanner between lanes, waves | leaks lower a cosmetic network health only |
| Router Racing | crossing the finish line | intersections and checkpoints (car stops) | 3 lanes, throttle/brake, traffic, cones | bumps only slow the car; misroutes cost ~1.6 s |

Goal-based games ("ends when reaching…") send a `complete` event from the scene; the
runner then finishes and grades. Unanswered optional questions score 0.
