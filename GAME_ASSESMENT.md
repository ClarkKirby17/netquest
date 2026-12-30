# Game Assessment: Progress Ledger

Last updated: 2026-12-06 (Phase U part 4: admin menu + Door Challenge in Phaser)
Updated by: (account / session name)

## Current state

- **Current phase:** Phase 7 (approved 2026-12-06), the four remaining games
- **Phase status:** code delivered, untested; waiting for build + preview tests of each game
- **Design doc:** `GAME_ASSESSMENT_DESIGN.md` (keep it in the repo root next to this file)
- **Branch:** (fill in)
- **Last commit:** (fill in)

## Phase 1 findings that change the master prompt

1. Auth is Auth.js v5 (Credentials + JWT), not Supabase Auth. Supabase is Postgres only; no supabase-js client in `src/`. RLS policies based on `auth.uid()` cannot work. Server connects via `DATABASE_URL` (pooler, owner role), which bypasses RLS. → New tables: RLS enabled, no policies (deny-all to PostgREST); authorization in server code via `requireRole` + ownership checks.
2. Phaser is not installed. Add `phaser` in Phase 4.
3. No `drizzle/` migrations folder. Schema is managed with `drizzle-kit push`. Changes must be additive; back up before pushing.
4. Four roles: student, instructor, admin, superadmin. `/admin/*` layout admits only `admin`; admin actions accept admin + superadmin.
5. An arcade already exists (`/student/arcade`: door, packet-run, net-cli; React canvas, not Phaser; `game_scores`, `game_slug` enum). Leave it untouched; use a new enum for assessment games.
6. Lesson `completed` today means "last page read" (set in `completePage`). It is read in learning.ts, gamification.ts, reports.ts, instructor/students, student/profile.
7. `deleteLesson` / `deleteModule` hard-delete with cascade. Game assessments with attempts need a delete guard.
8. Two copies of middleware/auth files (root and `src/`); only the `src/` copies are live.
9. Middleware matcher does not include `/games/*`.
10. `public/` was not in the zip (arcade sprites reference `/packet-run/*.png`).
11. `.env.local` with live secrets was in the zip.

## Locked decisions

1. Lesson completion: add `lesson_progress.readCompletedAt`. `completed` means "all requirements met".
2. Grandfathering: lessons already `completed = true` stay complete.
3. Authors: admin and superadmin only in v1. `instructorId` nullable for later.
4. RLS: enabled with no policies (deny-all) on new tables. Confirmed by finding 1.
5. Cooldown: supported, same idea as `quizzes.cooldownMinutes`.
6. Arcade tables (`game_scores`, `door_questions`, `cli_*`) and `game_slug` enum untouched.
7. Art: placeholder art from Phaser primitives plus CC0 tilesets first.
8. ~~Game unlocks after the lesson is read~~ → superseded by 12.
9. Deleting a MODULE whose game assessment has student attempts is blocked (FK `restrict` + guard in `deleteModule`). Lessons are never blocked.
10. Unpublishing/deleting a published game recomputes MODULE completion for students who finished the lessons.
12. (2026-12-06) Game assessments are PER MODULE, one per module. A published game is the module's final assessment: it unlocks when every lesson in the module is complete; passing it completes the module and unlocks the next. Lesson completion = read to the end.
13. (2026-12-06) Module quizzes are removed from the website. Quiz tables and past attempts stay in the database (no drop). Modules without a published game complete on lessons alone.
14. Modules completed before a game was added stay completed (grandfathered).
15. (2026-12-06) Results screen shows motivational feedback matched to the outcome (perfect / comeback / pass / near miss / out of attempts / low).
16. (2026-12-06) Retro sounds: user drops mp3s in `public/sounds/` (names in `public/sounds/README.txt`); missing files fall back to synthesized 8-bit beeps. Mute toggle in the game HUD, remembered per browser.
17. (2026-12-06) Professor leaderboard Reset = ERASE their own students' points to 0 (permanent). Needs typed confirmation, audit log entry, scoped to `studentProfiles.instructorId = me`.
18. (2026-12-06) Lessons get: YouTube links and uploaded videos (full playback), and in-lesson mini quizzes inserted from the editor toolbar like any block. Types: multiple choice, identification (several accepted answers, case-insensitive), matching, true/false; admin picks per quiz. Student must answer correctly to unlock the next page; unlimited tries; explanation shown as a hint after 2 wrong tries. Answers never sent to the browser; graded on the server.
11. Schema changes go through `drizzle-kit push --strict` (shows the SQL and asks before running). Additive only: no drops, renames or type changes. Back up first.

## Open items awaiting the user

- [x] Design approved (incl. section 8)
- [x] Phase 3a push (2026-12-05): all CREATE/ADD, RLS enabled on 7 tables
- [ ] Run `npm run db:backfill-read` (confirm)
- [ ] Phase 3b tests: not reported yet (user approved Phase 4 directly)
- [ ] Phase 4 tests: not reported yet (user approved Phase 5 directly)
- [ ] Run `sql/game-assessments-per-module.sql` (step 1 check, step 2, step 3), then `npx drizzle-kit push --strict` should report no changes
- [ ] Delete the quiz files (see Phase 5 notes below), unzip phase-5, `npm run build`
- [ ] Phase 5 tests (Network Explorer as admin preview, then publish and test as a student)
- [x] Build order chosen: quiz cleanup → Phase 7 (four games) → leaderboard reset → lesson videos + mini quizzes → Phase 6 hardening
- [ ] Unzip feedback-and-sounds.zip over phase-5
- [ ] Unzip quiz-cleanup.zip; optionally run `sql/quiz-cleanup-badges.sql`; build; check Analytics + Reports pages (admin and instructor) and the student profile
- [ ] Phase 7: build; admin Preview each of the 4 new games with 4–6 questions; report issues
- [ ] L1: as an instructor, open Leaderboard, reset with RESET; check students' points are 0, other classes unchanged, students got a notification, audit log entry exists
- [ ] Approve L2 (lesson videos)
- [ ] List what "settings or stuffs" are not working (page, what you click, what happens)
- [ ] Confirm the landing-page hotfix works after deploy

Resolved 2026-12-05 (all recommended defaults): 1 free restart (0–3); questions as a
React overlay; routes `/games/<game>/<assessmentId>`; wrong answers retry once at 50%
penalty; add vitest; one game per lesson; `public/` exists in the repo (just not zipped).

## Task checklist

| Phase | Task | Status |
|---|---|---|
| 1 | Inspect project | Done (re-run 2026-12-05) |
| 2 | Design document | Done, awaiting approval |
| 3a | Schema additions in `schema.ts` | Done, pushed |
| 3a | `readCompletedAt` column + backfill script | Done; backfill run to confirm |
| 3b | Completion rule in `completePage` + delete guard | Done, untested |
| 3b | Admin list / create / edit / question builder / publish / unpublish / delete / static preview | Done, untested |
| 4 | Session engine: start/resume, open question, answer + grading, pause/resume, restart, finish, expiry, progress, lesson completion (moved up from Phase 6) | Done, untested |
| 4 | `/games/<game>/[id]` routes, middleware, GamePage access checks | Done, untested |
| 4 | PhaserHost, bridge, registry, foundation test scene (sandbox) | Done, untested |
| 4 | useGameFocusGuard, fullscreen/interrupt overlays, pause menu, HUD, results, touch controls | Done, untested |
| 4 | Quick Mission countdown + auto-start (design §8) | Done, untested (needs a published game → Phase 5) |
| 4 | Student game card on lesson + Reader "game required" state + module pills | Done, untested |
| 4 | Admin Preview → playable preview | Done, untested |
| 5 | Network Explorer: 3 maps (lab/office/datacenter), generated pixel art, tilemap + collision, animated player, devices with ?/✓/✗, packets, particles | Done, untested |
| 5 | Shared BaseAssessmentScene for the remaining games | Done |
| 5 | "Devices to complete" (requiredInteractions) → Finish button; publish check | Done, untested |
| 5 | Network Explorer `playable: true` (can be published) | Done |
| 5+ | Per-module change: schema + SQL migration, engine, admin picker, module game card, Quick Mission on the module's last lesson | Done, untested |
| 5+ | Quizzes removed from progression, nav and routes (student/admin/instructor) | Done, untested |
| 5+ | Motivational results feedback, retro sound files + mute toggle | Done, untested |
| 5+ | Quiz cleanup: game results report + CSV (`games`), analytics game pass rates, profile stats/activity, XP + First Try/Perfect Score badges on first game pass, maintenance counts, copy, seeds create a published Network Explorer for Module 1 | Done, untested |
| 7 | Goal-based endings (`endsWhen`), scene status line in HUD, shared `core/art.ts` | Done, untested |
| 7 | Packet Jumper: seeded platformer, laser checkpoint gates, data coins, collision blobs (stomp/bump), lives refill, destination host goal | Done, untested |
| 7 | Subnet Maze: seeded backtracker maze (7/9/11 cells), doors on the route, keys in dead ends, exit opens with keys | Done, untested |
| 7 | Firewall Defense: 4 lanes, scanner, waves, held-at-wall auto inspect, rule console between waves, blocked/leaked | Done, untested |
| 7 | Router Racing: 3-lane road, throttle/brake, traffic + cones (slow only), stops at intersections/checkpoints, finish line | Done, untested |
| 7 | All five games `playable: true` (publishable) | Done |
| 7+ | Packet Jumper: gate opens only at the laser + on the ground; Mario-style jump (hold/tap, faster fall, momentum, coyote + buffer); pits/platforms sized from the jump per speed | Done, untested |
| 7+ | HUD progress meter (`progress` bridge event) | Done, untested |
| 7+ | Firewall Defense: harmless traffic (HTTPS/DNS/SMTP) + false alarms, Difficulty setting, lane switching on Hard | Done, untested |
| 7+ | Router Racing: continuous traffic (slower to overtake, faster passing you), cross traffic at intersections, Distance-between-stops + Traffic settings, distance meter + 100 m posts | Done, untested |
| 7+ | Subnet Maze: chasing ghost (on/off setting), blocked by closed doors, scared + stunned by each answered door, catch = back to last door | Done, untested |
| 7+ | Router Racing fix: wide world + height-based zoom (traffic was off-screen on wide monitors), traffic spawns at view edges + pre-placed ahead, stops 2–3× farther (≈10/18/27 s) | Done, untested |
| 7+ | Subnet Maze: loops added only inside door regions (simulated: doors still required in 1,200/1,200 mazes; ≥1 loop small, ≥5 medium, ≥9 large) so the ghost can be walked around | Done, untested |
| 7+ | Firewall Defense: threat speed Fast + Rapid | Done, untested |
| 7+ | Router Racing traffic: car-following (78 px gap), faster cars change lanes to overtake, traffic yields to the player, caps light 3 / normal 5 / heavy 8 (simulated: 4 overlapping frames in 288k, ~700 overtakes) | Done, untested |
| 7+ | Router Racing sudden swerves: slower cars ahead (≥140 px in front) signal ~1 s (blinking indicators) then change lane, possibly into yours; per-second chance light 3% / normal 8% / heavy 16% per car; 4.5 s cooldown; never into other traffic | Done, untested |
| 7+ | Router Racing power-ups (setting, default on): ⚡ turbo 3.2 s (×1.8 speed, knocks traffic aside, trail), 🛡 shield (absorbs one bump), 📡 route flush (clears traffic ahead); 1–2 per stretch; never affect the score | Done, untested |
| 6 | Bonus XP computed on the server (`xpForPass`: base 40 + margin, +15 flawless, +10 finished in half the time), shown on the results screen, first pass only | Done, untested |
| L1 | Professor leaderboard reset: /instructor/leaderboard (class standings + danger zone), typed RESET, optional reason, students notified, audit log with points erased; only total_points of THIS professor's students | Done, untested |
| L2 | Lesson videos: YouTube button (id only, youtube-nocookie player) + Upload video (MP4/WebM ≤200 MB, browser → Blob via /api/blob/video, staff-only token, progress bar); lessons store placeholders, sanitizer keeps only validated ones, reader renders players; CSP frame-src/media-src/connect-src | Done, untested |
| L3 | Lesson mini quizzes ("quick checks"): editor button + builder (MC / true-false / identification with several accepted answers / matching, optional hint + explanation); stored as `<div data-quiz>` in the lesson, validated + re-keyed by the sanitizer; reader sends questions WITHOUT answers; `answerLessonCheck` grades on the server (1.2 s between tries, unlimited, hint after 2 wrong); `completePage` refuses a page with unanswered checks (pages already passed stay open, completed lessons unaffected); new table `lesson_check_results` | Done, untested |
| 6 | Unpublish/delete/move recompute is set-based (1 query + 1 upsert; hooks only for students actually flipped) | Done, untested |
| 6 | Security: reset-code guesses capped (5/15 min), codes from crypto.randomInt, session ids validated as UUIDs, CSV formula-injection guard | Done, untested |
| 6 | vitest: 44 unit tests (grading, settings/anchors, lesson checks, sanitizer, embeds); verified passing with a local stand-in runner | Done |
| 6 | Known risk (pre-existing): the old arcade (`/student/arcade`) sends door-question answers to the browser and trusts the browser score (clamped 0–1000, daily limit). Plan: leaderboard points move to the server-graded Assessment Tasks in Phase U; retire or rework arcade points then | Open |
| 8 | Full test pass | Not started |

## Files created or modified

Phase U part 4 (decided 2026-12-06: classic Door Challenge + Packet Run become arcade game types rebuilt in Phaser,
server-graded; Packet Run gets questions at router checkpoints; ADMINS ONLY create arcade games (professors lose
"Game questions" when the old Door Challenge is retired); Net CLI keeps its missions and points but moves to a
full-screen /games page with the same fullscreen/focus rules):
- Admin menu: "Module games" (/admin/game-assessments, module kind only) and "Arcade games" (/admin/arcade: pick a
  game type → create; list arcade games with plays/players). "Question pool" removed from the admin menu.
- Door Challenge (`src/games/door-challenge/*`, `/games/door-challenge/[assessmentId]`): corridor of rooms, a sealed
  door per question (any answer opens it), drones on Medium/Hard push back to the room entrance. GAMES entry with
  `arcadeOnly: true`; NEEDS `sql/arcade-door-challenge.sql` (enum value). Smoke-tested headless with real Phaser.
- 2026-12-06 later decisions: Classic games section removed from /student/arcade (a temporary "Net CLI" tile links to
  the old /student/arcade/net-cli until its full-screen version exists). Door Challenge STAYS as built (one door per question,
  answered in the question pop-up): user declined the A/B/C walk-through doors. Net CLI stays a terminal (NOT Phaser) but becomes an ADMIN-CREATABLE arcade game type too
  (admin builds the mission's objectives in the arcade editor); for server grading, extract the CLI interpreter from
  components/arcade/NetCli.tsx into lib and replay the student's command log on the server with cli-types.isObjectiveMet.
- Built-in arcade games (2026-12-06): one published arcade game per game type is created automatically
  (`lib/game-assessments/starter.ts` ensureBuiltinArcadeGames, called by /student/arcade and /admin/arcade) with 5
  starter questions (`game_questions.is_starter`). Adding the admin's first own question archives that game's starters
  (saveQuestion). Built-ins (`game_assessments.is_builtin`, unique per game) can't be deleted. NEEDS
  `sql/arcade-defaults.sql`. New game types (Packet Run, Net CLI) get their built-in automatically once added.
- Packet Run DONE (`src/games/packet-run/*`, `/games/packet-run/[assessmentId]`): auto-runner, jump red blocks, duck
  storms, stops at each router for its question; crash = slowed only. arcadeOnly; NEEDS `sql/arcade-packet-run.sql`.
  Smoke-tested headless (camera uses centerOn because Phaser zooms around the view centre). Its built-in arcade game
  appears automatically. Featured game on /student/arcade now also stays in the grid.
- Remaining (in order, Packet Run done): ~~Packet Run Phaser~~ (runner, router checkpoints = questions, arcadeOnly, enum value);
  Net CLI full-screen page (/games/net-cli/[missionId]? keep NetCli logic + lib/arcade submitRun);
  import the old Question pool (door_questions) into a draft Door Challenge arcade game; retire old Door Challenge
  + Packet Run from /student/arcade and remove instructor "Game questions" nav.

Phase U part 3 (Arcade games), written to D:\nq2. NEEDS sql/arcade-games.sql (kind enum, module_id nullable + CHECK,
points_per_run, cover_url, game_sessions.points_awarded):
- New: `lib/game-assessments/arcade.ts` (awardArcadeRun, arcadeGamesFor, scoringRunsToday; setting arcade_scoring_runs),
  `arcade-rules.ts` (appDayStart in APP_TIMEZONE default Asia/Manila, pointsForRun), `components/arcade/GameArt.tsx`,
  `components/game-assessments/CoverField.tsx`, `sql/arcade-games.sql`
- Modified: schema (gameAssessmentKindEnum, kind, nullable moduleId, pointsPerRun, coverUrl, sessions.pointsAwarded),
  engine (arcade always open; closeSession awards points, no XP/module), admin.ts (left joins), validators (kind),
  admin game-assessments actions/list/new/[id], DetailsFields, GamePage (exit → /student/arcade, intro runs left),
  Screens (arcade intro chips + points result), uploads.ts (covers folder), student/arcade page (y8 portal:
  featured, type filter, tiles, classic games section), globals.css, tests (arcade rules)

Phase U part 2 (bigger student UI), written to D:\nq2:
- Sign-out confirmation: `components/app/SignOutButton.tsx` (alertdialog; pref `nq:confirm-signout`), used in AppShell + ProfileMenu
- Notifications page: `app/(app)/account/notifications/{page,actions,loading}` (all roles; bell → /account/notifications;
  open = mark read + go to internal link only; mark all read; clear read)
- `lib/standings.ts` (shared ranking, ties share a rank) → new leaderboard (podium, your standing, rows with bars,
  My class / My section / Everyone)
- Achievements: level ring + 10-segment ladder, closest badge, badges grouped with progress + rarity
- Dashboard: hero (level, XP, continue → next lesson or module game), stats, module "route", class standings,
  latest badges, recent activity, Assessment tasks link (replaces "Arcade coming next phase")
- Settings: identity header, Account details (course/section/professor, member since, last sign-in),
  Preferences (game sounds, reduce motion, larger text, compact sidebar, ask before sign out, Quick Mission)
  via `components/app/ClientPrefs.tsx` (html data attributes) + `account/PreferencesForm.tsx`, sign-out card

Phase U part 1 (loading feedback), written straight to D:\nq2 via the device bridge:
- New: `src/components/ui/SubmitButton.tsx` (useFormStatus; spinner via `button[data-pending]` CSS),
  `src/components/app/NavProgress.tsx` (top bar, mounted in `src/app/layout.tsx` inside Suspense),
  `src/components/app/PageSkeletons.tsx`, loading.tsx for student modules/[id]/arcade/leaderboard/achievements/profile,
  admin modules/users/approvals/game-assessments(+[id]), instructor approvals/students/leaderboard,
  superadmin admins/audit, and `src/app/games/loading.tsx`
- Modified: 33 form files (65 submit buttons → SubmitButton), `src/app/(app)/loading.tsx`, `globals.css`,
  `PhaserHost.tsx` ("Loading game…" until the scene's ready event)
- Note: the old quiz route files are still on the user's disk (delete-quiz-files.ps1 never ran):
  app/(app)/{admin,instructor,student}/quizzes, components/quiz, lib/quiz.ts, lib/quiz-actions.ts

Phase 6:
- New: `vitest.config.ts`, `tests/{grading,games,lesson-checks,sanitize}.test.ts`
- Modified (user applies with commands, the zip does NOT ship package.json because the user's copy has phaser and other installs): `package.json` via `npm install -D vitest` + `npm pkg set`; `src/lib/game-assessments/{completion,grading,engine}.ts`,
  `src/lib/gamification.ts`, `src/components/games/overlays/Screens.tsx`, `src/app/(auth)/actions.ts`,
  `src/lib/ratelimit.ts`, `src/app/games/actions.ts`, `src/lib/reports.ts`

L3 lesson mini quizzes:
- New: `src/lib/lesson-checks/{spec,reader}.ts`, `src/components/editor/{CheckBuilder,LessonCheckNode}.tsx`,
  `src/components/lessons/LessonCheckCard.tsx`, `sql/lesson-checks.sql`
- Modified: `src/db/schema.ts` (`lessonCheckResults`), `src/db/reset.ts`, `src/lib/sanitize.ts`, `src/lib/learning.ts`
  (`readerContext` → `checkSpecs`/`checkKeysByPage`; `completePage` gate), `src/app/(app)/student/actions.ts`
  (`answerLessonCheck`), `src/app/(app)/student/lessons/[id]/{page,Reader}.tsx`, `src/components/editor/RichEditor.tsx`,
  `src/app/globals.css`

L2 lesson videos:
- New: `src/lib/embeds.ts`, `src/components/editor/MediaEmbeds.ts`, `src/app/api/blob/video/route.ts`
- Modified: `src/lib/sanitize.ts` (validated placeholders), `src/lib/learning.ts` (`readerContext` renders embeds),
  `src/components/editor/RichEditor.tsx` (YouTube + Upload video buttons), `next.config.ts` (CSP), `src/app/globals.css` (`.nq-embed`)
- Known limit: removing a video from a lesson doesn't delete the file from Blob storage (clean up in the Vercel dashboard if needed)

L1 leaderboard reset:
- New: `src/app/(app)/instructor/leaderboard/page.tsx`
- Modified: `src/app/(app)/instructor/actions.ts` (`resetClassLeaderboard`), `src/lib/nav.ts` (instructor Leaderboard item)

Phase 7:
- New: `src/games/core/art.ts`; `src/games/{packet-jumper,subnet-maze,firewall-defense,router-racing}/{index,textures}.ts` + `scenes/*`
- Modified: `src/games/core/{bridge,BaseAssessmentScene}.ts`, `src/games/registry.ts`, `src/lib/game-assessments/games.ts`
  (`endsWhen`, all `playable: true`), `src/components/games/{GameRunner,GamePage}.tsx`, `overlays/Screens.tsx`

Quiz cleanup:
- Modified: `src/lib/{reports,gamification,learning}.ts`, `src/lib/game-assessments/engine.ts`,
  `src/components/analytics/{AnalyticsView,ReportsView}.tsx`, `src/app/(app)/{admin,instructor}/reports/[type]/route.ts`,
  `student/{profile,leaderboard}/page.tsx`, `superadmin/maintenance/page.tsx`, `src/app/{page,layout,not-found}.tsx`,
  `src/app/(auth)/layout.tsx`, `src/db/{seed,seed-production}.ts`
- New: `src/db/seed-game.ts`, `sql/quiz-cleanup-badges.sql` (optional text update)
- CSV report key changed: `/…/reports/quizzes` → `/…/reports/games`

Phase 5:
- New: `src/games/network-explorer/{index,maps,textures}.ts`, `scenes/{BootScene,WorldScene}.ts`, `src/games/core/BaseAssessmentScene.ts`
- New: `sql/game-assessments-per-module.sql`
- Modified: `src/db/schema.ts` (moduleId, lessonId nullable legacy, ga_module_idx), `src/lib/learning.ts` (finalAssessments, no quizzes),
  `src/lib/game-assessments/{engine,admin,completion,student,validators,games}.ts`, `src/games/registry.ts`,
  `src/components/games/{GameRunner,GamePage}.tsx`, `overlays/{Screens,FocusOverlays}.tsx`,
  `src/components/game-assessments/{GameAssessmentCard,DetailsFields}.tsx`, admin game-assessment pages + actions,
  `src/app/(app)/admin/actions.ts`, `src/app/(app)/student/modules/{page,[id]/page}.tsx`, `student/lessons/[id]/{page,Reader}.tsx`,
  `src/app/(app)/instructor/page.tsx`, `src/lib/nav.ts`
- DELETED (user removes): `src/app/(app)/{student,admin,instructor}/quizzes/`, `src/components/quiz/`, `src/lib/quiz.ts`, `src/lib/quiz-actions.ts`

Phase 4:
- New: `src/lib/game-assessments/{grading,engine,student}.ts`; `games.ts` gained `placeQuestions`
- New: `src/app/games/{actions.ts,layout.tsx}` + `src/app/games/<5 games>/[assessmentId]/page.tsx`
- New: `src/components/games/{GameRunner,GamePage,PhaserHost,TouchControls}.tsx`, `useGameFocusGuard.ts`, `sfx.ts`, `overlays/{FocusOverlays,QuestionOverlay,Screens}.tsx`
- New: `src/games/{registry.ts,core/bridge.ts,sandbox/index.ts}`
- New: `src/components/game-assessments/GameAssessmentCard.tsx`, `src/components/lessons/QuickMissionTransition.tsx`
- Modified: `src/middleware.ts` + `src/auth.config.ts` (/games), `src/app/globals.css` (animations),
  `student/lessons/[id]/{page,Reader}.tsx`, `student/modules/[id]/page.tsx`, `admin/game-assessments/[id]/page.tsx`
- Dependency: `phaser@3` (user installs; not hand-added to package.json)

Phase 3b:
- `src/lib/learning.ts`: `completePage` records `readCompletedAt`; new exported `recomputeLessonCompletion`
- `src/app/(app)/admin/actions.ts`: delete guard in `deleteLesson`, `deleteModule`
- `src/app/(app)/admin/modules/[id]/page.tsx`: `?error=` banner
- `src/lib/nav.ts`: admin "Game assessments" item
- New: `src/lib/game-assessments/{games,validators,admin,completion}.ts`
- New: `src/app/(app)/admin/game-assessments/{actions.ts,page.tsx,new/page.tsx,[id]/page.tsx}`
- New: `src/components/game-assessments/{QuestionBuilder,SettingsForms,DetailsFields,FlashBanner}.tsx`, `styles.ts`

Phase 3a:
- `src/db/schema.ts`: 6 enums, 7 tables (all `.enableRLS()`), `lesson_progress.readCompletedAt`, new types
- `src/db/reset.ts`: new tables in the wipe list
- `src/db/backfill-read-completed.ts`: new
- `sql/game-assessments-rls-check.sql`: new
- `package.json`: `db:backfill-read` script

Hotfix (2026-12-05, outside the phases): signed-in users visiting `/` go to their dashboard.
- `src/middleware.ts`: `"/"` added to the matcher
- `src/auth.config.ts`: `authorized()` redirects `/` for signed-in roles

## Database changes applied

L3: `sql/lesson-checks.sql` (table `lesson_check_results`, RLS on). Applied: (yes/no, date)

3a pushed 2026-12-05: 6 enums, 7 tables (RLS on), `lesson_progress.read_completed_at`. Backup taken: (yes/no, date)

## Errors / blockers

- 2026-12-06: lesson quizzes invisible to students. Cause: React re-wrote the lesson HTML on the first state update after hydration, detaching the quiz slot elements the portals render into. Fix: page HTML in a memoized `LessonHtml` component (Reader.tsx). Reproduced and verified fixed in Chromium (dev + prod React 19). Written straight to D:\nq2.

None.

## Exact next step

1. User: run `sql/lesson-checks.sql` if not yet, unzip `phase-6.zip`, `npm install -D vitest`, `npm pkg set scripts.test="vitest run"`, `npm test`
   (expect 44 passing), `npm run build`, `npm audit` (paste output), test steps in the chat.
2. Then Phase U (below).
3. Phase U (UI polish, decided 2026-12-06), using the design skills:
   - DECIDED 2026-12-06: the page is called "Arcade games" (nav renamed). Standalone games are never locked;
     each game gives leaderboard points for only the first 3 runs per student per day (later runs: no points).
   - Assessment Tasks page (replaces the removed quizzes page), y8-style game portal: STANDALONE
     assessment games, separate from the module final games (own records, not tied to a module),
     reusing the 5 game engines with their own questions; admin sets an attempt limit; passing/score
     gives leaderboard points awarded on the server; locked games shown greyed with the reason.
     Needs a DB change (game_assessments.module_id nullable + kind, or a new table): plan + backup first.
   - Landing page rewrite (5 games, lessons → quick checks → module game; drop "3 arcade games").
   - Sign-in/up/forgot/reset/verify/pending redesign; outdated right panel copy.
   - Loading: top navigation progress bar, per-page skeletons, pending state on every submit button,
     "Loading game…" screen; empty states; mobile/contrast pass.
   - Ask the user to connect the project folder in the desktop app so pages can be viewed directly.
4. Phase 8 full test pass.

---

## Resume prompt (paste into a new chat or account)

I'm continuing the NetQuest Game-Based Assessment System in a new session.
Attached: this progress file (GAME_ASSESMENT.md), GAME_ASSESSMENT_DESIGN.md, and a
zip of my current project (without node_modules, .next and .env files).

Please:
1. Read the progress file and design doc; summarize the current phase, what's done, and the exact next step.
2. Check them against the attached project. The project wins over the progress file.
3. List what's done, what's unfinished, and any mismatch.
4. Don't repeat finished work or overwrite existing changes.
5. Ask me to confirm before continuing; don't start a new phase without my approval.
6. Same rules: server-side grading only, additive database changes, back up before any push.
7. At the end of every step, give me an updated progress file.

I won't share passwords, keys, or .env contents.

### Packet Run: dinosaur-style rework (2026-12-06)
- Collisions are now tall red towers in 3 sizes (36/48/60 px), in clusters of 1–3 (big ones at most in pairs).
- Broadcast storms fly in toward the packet at 3 heights: low (jump), middle (duck), high (run under). Easy has middle only; medium adds low; hard adds high.
- Hold jump for a higher jump; a tap is a short hop. Speed ramps up over the run (+25/35/45% by difficulty).
- First obstacle of each kind gets a hint label (JUMP ↑ / DUCK ↓ / RUN UNDER); 5 s control hint at start.
- Spacing per question increased (1500/2100/2900) so there are more obstacles between routers.
- All game files now use `import * as Phaser from "phaser"` (Phaser 3.90's ESM build has no default export; this silences the webpack warning).
- /sounds/*.mp3 404s are expected: optional files; synth fallback plays meanwhile.

### Router Racing: no more teleporting cars (2026-12-06)
- Bumps no longer snap the other car 78 px in one frame. Rear-ending shoves it forward (pushV), side-swipes knock it off the lane line (kickX), a car that hits you bounces back; each wobbles (spin). Only the overlap is resolved.
- Traffic that finds you right in front eases off to open the gap instead of being yanked back.

### Net CLI as an arcade game type (2026-12-06)
- **SQL to run first: `sql/arcade-net-cli.sql`** (enum value `net-cli`, table `game_cli_objectives`, column `game_sessions.cli_log`). The app queries `cli_log` on every game session, so run it before restarting the dev server.
- `lib/cli-sim.ts`: the device simulator as a pure `step(state, command)`; the browser terminal and the server grader share it. `replay(log)`, `cleanLog`, `objectivesMet`. Tests: `tests/cli-sim.test.ts`.
- `GAMES["net-cli"]`: arcadeOnly, `terminal: true`, no settings/anchors. Registry entry is a stub (never loaded).
- Engine: terminal games have no questions. `closeSession` grades by replaying the log sent with Finish / time-up (or the last saved one); score = objectives met, percent = share met; then the normal arcade points rule (first 3 runs/day). `saveCliLog` (browser saves 1.5 s after typing) so reloads/expiry still grade what was typed; `sessionPayload.cliLog` restores the screen after a reload.
- `/games/net-cli/[id]`: same GamePage/GameRunner (fullscreen, focus guard, restarts, timer, results); `components/games/CliTerminal.tsx` replaces the Phaser canvas. P doesn't pause in the terminal (use the pause button).
- Admin: editor's Questions tab becomes **Objectives** (add/remove/reorder; `CliObjectiveForm` shows only the needed fields). Briefing = Instructions; time limit = Settings rules. Adding the first own objective deletes the starters.
- Built-in Net CLI game: 6 starter objectives, 10 min.
- Student arcade: the temporary "Command line" tile is gone; Net CLI shows in the grid like the others. The old `/student/arcade/net-cli` page and professors' CLI missions still exist (cleanup later).

### Every game can be a module game (2026-12-06)
- Removed `arcadeOnly` from Door Challenge, Packet Run and Net CLI, so all 8 games show in the module game picker. (The flag and its checks stay, unused, in case a future game needs it.)
- A module's Net CLI game counts objectives on the student's module card ("6 objectives · pass at 70%"); passing it completes the module and gives the first-pass XP like any module game.

### Clean-up: classic arcade, Question pool, CLI missions, old quizzes retired (2026-12-06)
- `sql/import-old-games.sql` (run after arcade-net-cli.sql): copies active `door_questions` into draft Door Challenge arcade games of 15 ("Imported questions N"), and each active `cli_missions` row with objectives into a draft Net CLI arcade game ("<title> (imported)", briefing → instructions, time limit kept). Old tables untouched. Idempotent (skips existing titles). Tested on a local Postgres: 32 questions → 15/15/2, one mission → 2 objectives, re-run no-op.
- Instructor nav: "Game questions" and "CLI missions" removed (admins own arcade content).
- Files to delete (user runs the PowerShell command; device shell unavailable): student/arcade/[slug] + actions.ts, components/arcade/{DoorChallenge,PacketRun,NetCli,shell}.tsx, admin/questions, instructor/questions, instructor/missions, components/questions, components/missions, lib/{question-actions,mission-actions,cli-missions,quiz,quiz-actions}.ts, components/quiz, admin|instructor|student/quizzes. Nothing remaining imports them (checked).
- Kept: lib/arcade.ts (profile shows old game_scores runs), all old tables and their data.

### UI polish: sign-in pages and landing (2026-12-06)
- Auth layout: form left; right side a 1U patch panel with one port per game (`components/auth/PatchPanel.tsx`, CSS `.nq-rack/.nq-port/.nq-led` in globals.css). Link lights come up once left→right; reduced motion = lit and still. Small screens get a slim strip of the panel.
- Shared fields `components/auth/fields.tsx`: AuthField, PasswordField (show/hide), AuthSelect, AuthAlert, AuthHeading; sentence-case labels, `.nq-field` focus ring, aria-invalid/aria-describedby for errors. `DevCode.tsx` for the no-email dev code.
- Login ("Welcome back", forgot link beside the password label), register (segmented student/instructor switch, course+section side by side, queries sequential), forgot, reset, verify, pending all rewritten; server actions unchanged.
- Landing rewritten with current facts: traceroute hero kept; "One module, start to finish" (4 hops); "Eight games, always open" with the real game tiles (GameArt + catalogue names); students/instructors lists; team; sign-up band; footer. Removed: "three arcade games", difficulty multipliers, certificate, stats row, all-caps eyebrows.
- Checked with screenshots at 1440 and 390 wide (stubbed icons/fonts in the harness).

### Background music per game (2026-12-06)
- `components/games/music.ts`: original 4-bar chiptune loop per game (square/triangle lead, triangle bass from chord roots + style, noise drums), Web Audio lookahead scheduler; nothing downloaded. Tunes are editable text (16th-note steps: note / `-` hold / `.` rest; drums k/s/h).
- GameRunner: plays while the game runs, ducks to ~35% while a question is open, pauses with the pause menu / focus-loss overlays, stops on results and on leaving.
- Off switches: music button in the game bar (next to the sound mute), Account → Preferences "Game music" (`nq:music-off`), and the sound mute silences it too.
- Tests: `tests/music.test.ts` (every game has a tune, 64 steps, valid notes/drums). Player checked in headless Chromium (play/duck/pause/resume/switch/off). Preview of all 8 rendered to mp3 for the user.

### Phase 8: test pass, part 1 (2026-12-06)
- Unit tests: 61/61 pass (cli-sim 8, games 9, grading 17, lesson-checks 14, music 5, sanitize 8).
- Every import in src resolves once the retired files are deleted (236 files, 0 broken); no links to retired routes outside retired files. Syntax check clean.
- Headless smoke test of all 7 Phaser games (boot, ready, input, mark-done, render): no errors. Net CLI terminal checked separately.
- Not checkable here (no node_modules / database): full `tsc`, the build, and anything touching Supabase. Click-through checklist for the user: Claude Sheet "NetQuest test checklist" (https://claude.ai/artifact/WjDK6wZH1KvRYYRczYnp5V), 34 steps by role with expected results.

### Phase 8: test pass, part 2 — DONE (2026-12-06)
- User ran `npx tsc --noEmit`: 2 type errors fixed (GameRunner `pointsAwarded ?? 0`; learning.ts filters null moduleIds before `inArray`). Then clean.
- `npx vitest run` on the PC: 6 files, 61/61 pass. Harmless Vite note about `vitest.config.ts`; optional fix: rename to `vitest.config.mts`.
- Click-through checklist: all 34 steps Pass (setup, landing/auth, instructor, admin, student, superadmin).
- All planned phases complete. Open optional ideas: in-game sound effects per game, own mp3 songs per game, Router Racing buildings off the cross roads.

### In-game answering + Packet Invaders (game 9) (2026-12-06)
- **In-game answering** (`GAMES[g].inWorldAnswers`): for single-answer questions the game keeps running; React shows `AnswerBanner` (prompt + lettered answers A–F) and sends the scene `question` {anchor, prompt, choices with letters, triesLeft}. The scene spawns lettered objects; a pick → `answer` {choiceId} → server (`answerGameQuestion`, unchanged grading) → `answer-result` {correct, final, revealIds} → scene reacts; after final, `question-closed` + `mark-done`. Keys 1–6 also pick. Matching/ordering questions in these games still open the pop-up over a frozen game. The scene never learns the right answer before the server says. Base scene helpers: `onWorldQuestion/onAnswerResult/onQuestionClosed/pickAnswer`; picks blocked while one is pending and after final.
- **Packet Invaders**: vertical shooter (480×480 field). Waves per question (`wave-1..15`); knock out half a wave → ? capsule; shoot it → answer ships with letters. Auto-fire during waves; while answers are out only aimed shots (Space / E / touch) can pick, and shots already in the air are cleared, so nothing is picked by accident. Wrong = red burst (+ tries left), out of tries = right ship glows. Correct = 12 s spread shot. Shields only (3), reboot on 0: no game over, only answers score. Settings: difficulty, speed. Own music track (C minor march).
- **SQL to run: `sql/arcade-packet-invaders.sql`** (adds the enum value; the built-in arcade game then creates itself).
- Checks: Phaser types now staged → all `src/games/**` type-check against the real Phaser .d.ts; unit tests 61/61; 242 files, 0 broken imports; headless bot plays 3 waves with intended picks only; full GameRunner + banner + keys flow tested with a stubbed server (open → wrong → right ×3 → finish).
- Next: in-game answering for Packet Run, Router Racing, Door Challenge; then the other 6 new games.

### In-game answering for Packet Run, Door Challenge, Router Racing (2026-12-06)
- All three now have `inWorldAnswers: true` (single-answer questions; matching/ordering still use the pop-up).
- **Packet Run**: at a router the packet runs in place (background keeps scrolling); lettered answer packets come along the wire at jump height (`TOKEN_Y = GROUND-78`, 190 px apart) and loop round if passed. Jump into one to pick it. Standing or ducking can't touch them.
- **Door Challenge**: E at the door → lettered floor pads (3×2 grid in the lower part of the room, clear of the banner). Standing on a pad highlights it; E / Interact picks. Walking over pads never picks (a test caught accidental picks with step-to-pick, so it was changed).
- **Router Racing**: at the stop line, lettered route signs roll down the lanes (55 px/s, loop when passed). A sign in your lane waits at the car for 1.6 s; ↑ / E / Interact takes it. Touching a sign never picks it, so dodging is never answering.
- Tests: headless bots answered 3 questions in each game picking only what they aimed for (first a wrong letter, then the right one); type check against real Phaser types clean; unit tests 61/61; 0 broken imports.

### One SQL for all new games (2026-12-06)
- `sql/arcade-new-games.sql`: adds packet-invaders, botnet-boss, bit-breaker, packet-storm, signal-snake, data-center-chase, ping-pong to `assessment_game` (IF NOT EXISTS; tested twice on local Postgres). Real DB should then list 15 types. Unbuilt games stay invisible until their code ships.
- Dev: `app/error.tsx` shows the error message + first stack lines in development. (Admin preview crash reported once; gone after a restart.)

### Arcade lives (2026-12-06)
- Arcade runs of games you can get hit in (`GAMES[g].hasLives`: Packet Invaders, Packet Run, Router Racing, Door Challenge, Packet Jumper, Subnet Maze) get 3 lives. Heart meter in the HUD (`Hearts`, aria-label "Lives: n of 3"); intro chip "3 lives: the run ends when they're gone".
- Scenes call `loseLife(reason)` → bridge `hurt` → GameRunner takes a heart (ref-based, once per hit; ignored outside play/focus). At 0: toast "Out of lives!", then finish (server scores what's answered; unchanged rules). Results line "· out of lives". New session = full hearts.
- What costs a heart: Invaders enemy bullet; Packet Run obstacle; Racing real crash into traffic (not cones, not while shielded/turbo); Door Challenge drone; Packet Jumper hurt/fall; Subnet Maze caught by the ghost. Scenes hide their own lives/shields text in arcade runs (`cfg.lives`).
- Module games and Network Explorer / Firewall Defense / Net CLI: no lives (nothing to die from / module progress shouldn't end on dodging).
- Tested: hearts 3→2→1 from real enemy fire; forced hits 3→0 end the run, "out of lives" on results, a 4th hit ignored.

### Botnet Boss (game 10) (2026-12-06)
- Boss fight, one phase per question (`phase-1..15`), 480×480 field. Ship moves freely in the lower band and auto-fires; the command server drifts across the top and fires ping patterns that rotate each phase (ring burst, aimed spread, spiral), faster each phase and with difficulty.
- Chip the firewall bar to 0 → the boss raises lettered shields (y≈225, clear of the banner); auto-fire stops, pings are cleared, only aimed Space/E shots pick. Right = critical-hit beam, phase over; wrong = that shield bursts and the boss fires a counter-ring; out of tries = right shield glows. Last phase: the server explodes ("Botnet down!").
- Ping hit = `loseLife` (arcade hearts). Module runs: 3 armor that recharges, never a game over.
- Wiring: enum `botnet-boss` (in `sql/arcade-new-games.sql`), GAMES entry (hasLives, inWorldAnswers), registry, GameArt (ServerCrash, `.nq-art-boss`), route `/games/botnet-boss/[assessmentId]`, music (D minor boss theme, 168 bpm), tests list.
- Checks: headless bot cleared 3 phases with intended picks only (wrong then right), one question per phase; type check vs real Phaser types clean; unit tests 61/61; 247 files, 0 broken imports.

### Bit Breaker (game 11) (2026-12-06)
- Brick-breaker, one level per question (`level-1..15`), 480×480 board. Paddle (← →) bounces the ball; bounce angle depends on where it lands. Seven brick layouts cycle by level; rows tinted per row.
- Break `need` bits (easy 6 / medium 8 / hard 10) → a ? capsule drops; catch it with the paddle → question. Missed capsule → another drops 1.5 s later. Board cleared early → it refills.
- Question: the ball docks on the paddle, bricks dim, lettered answer bricks slide in at y≈250 (below the banner). Move under a letter, press Space/E: the ball flies straight up and can only touch answer bricks, so bounces never pick. Right = "Bit flipped!", new layout drops in for the next level; wrong = that brick bursts, try again; out of tries = right brick glows. Last level clears the board.
- Ball lost (outside a question) = `loseLife` in arcade runs; module runs just get a new ball. Ball launches on Space or by itself after 1.5 s.
- Wiring: enum `bit-breaker` (already in `sql/arcade-new-games.sql`), GAMES entry (hasLives, inWorldAnswers), registry, GameArt (Blocks, `.nq-art-breaker`), route page, music (C major, 140 bpm), tests list.
- Checks: headless bot cleared 3 levels (caught capsules, wrong then right picks only); type check vs real Phaser types clean; unit tests 61/61; 252 files, 0 broken imports.

### Signal Snake (game 12) (2026-12-06)
- Snake on a 24×24 grid (20 px cells), one signal per question (`signal-1..15`). Arrows/WASD/joystick steer; up to two turns are buffered; no reversing. Step time easy 150 / medium 120 / hard 95 ms, scaled by the speed setting.
- Eat `need` data packets (easy 4 / medium 5 / hard 6) → a ? packet appears; eat it → question.
- Question: food is cleared, lettered answer packets appear in rows 10–19 (below the banner), spread ≥5 cells apart and never right in front of the head; the snake moves 1.4× slower. Steering into a letter picks it (picks blocked while one is pending; after the final result packets are inert). Right = "Signal boosted!", +3 length; wrong = that packet bursts; out of tries = right packet glows. Last signal: "Signal delivered!".
- Wall or own tail = `loseLife` in arcade runs; the snake respawns short along the bottom (progress kept) and waits for you to steer (or 1.2 s). Module runs: same respawn, no penalty.
- Wiring: enum `signal-snake` (already in `sql/arcade-new-games.sql`), GAMES entry (hasLives, inWorldAnswers), registry, GameArt (Cable, `.nq-art-snake`), route page, music (E minor, 126 bpm), tests list.
- Checks: headless BFS bot crashed once on purpose (1 heart lost, respawn ok), then cleared 3 signals picking only the letters it aimed for (wrong then right); type check vs real Phaser types clean; unit tests 61/61; 257 files, 0 broken imports.

### Games get harder as you play: the threat level (2026-12-06)
- **Shared threat level** (`BaseAssessmentScene.threat`, 0–10): rises with each finished question, with wrong answers (+0.25 per wrong in-game pick, +0.5 per question finished wrong) and with play time (1 unit per 75 s). Difficulty sets the start and rate: easy 0 + 0.4/unit, medium 1 + 0.55, hard 2 + 0.7 (Firewall Defense's "normal" counts as medium). Resumed runs keep their threat (finished questions replay). `onThreatUp(level)` fires at each whole number; most games show it ("Threat level n") and it's in every status line.
- **Difficulty setting added** to Subnet Maze and Router Racing (they ignored it before). Note: built-in arcade games use default settings (Easy); admins can change them per game.
- **Packet Invaders**: waves grow (rows 2–5, 7 columns at threat 5); armored trojans (2–3 hits) from 2; splitter spam (two fragments dive at you) from 3.5; divers swoop and shoot from 1 (more often, in pairs from 6); faster fire, aimed shots from 3, double volleys from 5; faster march and bullets; every 5th wave a C2 mini-boss (strafes, triple spread; the capsule only comes once it's down).
- **Botnet Boss**: a new pattern each phase (ring, aimed spread, spiral stream, wall with a gap, homing pings, telegraphed lasers); from phase 7 two at once. Rage under 35% firewall (faster, tinted); drones (3 hp, strafe and shoot) from threat 3, up to 3. Firewall wears down slower at higher threat.
- **Subnet Maze**: up to 5 ghosts (1 + threat/2) with habits: chaser, ambusher (heads 4 tiles in front of you, pink), wanderer (roams, pounces within 6 tiles, green). Room to run: a ghost only joins if your reachable area has ≥40 open tiles per ghost (the first needs 32), a crowded area slows them, ghost speed stays ≤0.86× yours. Maze is +1 cell on medium, +2 on hard, with more loops/cross-links. Scares last shorter at high threat.
- **Router Racing**: the road speeds up (+3.5% per threat); more traffic, more passers, more and quicker swerves; oil slicks (spin + slow, no heart) from 2; roadworks closing one lane (crash = heart, traffic moves over) from 4; never near a stop.
- **Packet Run**: faster with threat; extra obstacles appear ahead from 1.5 (more storm heights, taller and double towers, jump-then-duck combos from 5, rushing storms from 6); never within 340 px of a router.
- **Door Challenge**: drones now on every difficulty (every other room on Easy/Medium, every room on Hard), sway from 2, chase you in their room from 4 (≤0.8× your speed); laser gates in rooms ahead from 3 (telegraphed, on/off); a second drone per room from 5. Everything holds still while answer pads are out.
- **Packet Jumper**: blobs faster; stomped ones reboot after 9 s (out of sight) from 2; hop from 3; some shoot sparks along the ground from 5.
- **Bit Breaker**: faster ball; paddle shrinks (to 62%); armored top rows (2–3 hits) from 2; viruses drop from broken bits (catching one = heart) from 3; every other row slides from 4.
- **Signal Snake**: faster steps; firewall blocks (crash = heart) from 2, up to 12; packets expire and hop elsewhere from 4 (blink first).
- **Firewall Defense**: faster threats and arrivals; lane switching from threat 4 on any difficulty.
- Checks: type check vs real Phaser types clean; unit tests 61/61; 257 files, 0 broken imports; every game booted on easy and hard (hard with 6 questions pre-finished) with no errors; answer-flow bots pass for Invaders, Boss (hard: all 6 patterns + mixes seen, rage, drones, lasers), Bit Breaker, Snake (hard), Door (hard), Packet Run, Racing (hard: oil + roadworks seen); maze with 5 doors open on hard → 3 ghosts (chaser, ambusher, wanderer) in 135 tiles.

### Ping Pong (game 13) (2026-12-06)
- Pong against a router, one rally per question (`rally-1..15`), 480×480 court. ↑/↓ (W/S, joystick) moves your paddle; the bounce angle depends on where the ball lands; each return speeds it up a little (capped).
- Charge a rally with `need` returns (easy 4 / medium 5 / hard 6); slipping the ball past the router charges it fully → question.
- Question: extra balls vanish, the router steps off court, the ball docks on your paddle, lettered goals open in the right wall (y 220–462, below the banner). Line up and press Space/E: the shot flies straight and can only enter the goal in front of you; a miss hits the wall and comes back (no penalty). Right = "Ace!"; wrong = that goal bursts; out of tries = right goal glows. Last rally: "Match won!".
- Missing a rally ball = `loseLife` in arcade runs. Serve on Space or by itself after 1.3 s.
- Threat: faster ball (+5%/threat), router faster and its guess error shrinks, your paddle shrinks (to 65%), and from threat 6 a second ball (ping flood) joins now and then.
- Wiring: enum `ping-pong` (already in `sql/arcade-new-games.sql`), GAMES entry (hasLives, inWorldAnswers), registry, GameArt (CircleDot, `.nq-art-pong`), route page, music (A major, 150 bpm), tests list.
- Checks: headless bot won 3 rallies and picked only aimed goals (wrong then right); hard run at threat 6 had 2 balls and a 56 px paddle, no errors; type check clean; unit tests 61/61; 262 files, 0 broken imports.

### Packet Storm (game 14): a twin-stick shooter (2026-12-06)
- Replaces the planned dodge game (same slug `packet-storm`, so `sql/arcade-new-games.sql` still covers it). 640×480 arena, one wave per question (`wave-1..15`).
- Controls: WASD / joystick move; mouse aims (custom crosshair, system cursor hidden over the game); click/hold fires; arrow keys aim and fire that way (keyboard-only); touch: tap where to shoot. 24-round magazine, 1.1 s reload (R, or automatic when empty).
- Malware: rushers (charge, blow up on contact), shooters (keep ~170 px, circle, fire; loose aim at low threat), splitters (burst into 2 fast minis) from threat 2.5, armored trojans (5 hp) from 4, and a carrier at the end of every wave (16 hp + threat, fan shots, comes once the swarm has thinned, always drops a power-up). On-screen cap: easy 4 / medium 5 / hard 6 + 1.2 per threat. Kills sometimes drop power-ups: spread, rapid (no ammo use), pierce (3 enemies), shield (one hit).
- Question: wave clear → question. Lettered data-node targets appear from y 250 (below the banner), bullets in the air vanish, the gun switches to single shots (click / arrow / E). A shot only counts for the target nearest the crosshair when you fired (within 34 px), so a target in the way never gets picked by accident. Right = "Direct hit!"; wrong = that target bursts; out of tries = right target glows. Last wave: "Storm cleared!".
- Getting hit = `loseLife` in arcade runs (1.6 s invulnerable after); module runs: 3 armor that recharges.
- Threat: more malware per wave (+2.2 per threat), more on screen, faster enemies (+5%), faster and more frequent fire, double shots from 6, wider carrier fans from 5.
- Wiring: GAMES entry (hasLives, inWorldAnswers), enum comment, registry, GameArt (Crosshair, `.nq-art-storm`), route page, music (F minor, 172 bpm), tests list.
- Checks: a circle-strafing bot cleared 3 waves (hits 1 → 3 → 8 as the threat rose), picked only the targets it aimed at (the first build let a target in the line of fire take the shot: fixed with the crosshair rule); hard at threat 6 ran without errors; type check clean; unit tests 61/61; 267 files, 0 broken imports.

### Data Center Heist (game 15): a stealth game (2026-12-06)
- Replaces the planned chase (same slug `data-center-chase`, shown as "Data Center Heist"; `sql/arcade-new-games.sql` still covers it). One floor per question (`floor-1..15`), 26×18 tiles of 24 px, whole floor on screen.
- Floors: rows of server racks with 2–3 gaps each (aisles 3 tiles wide), a few stubs, always fully connected (checked, regenerated if not). Entrance bottom-left, exit top-right (locked until the floor's drive is pulled), a terminal on the top aisle, 3–4 cable closets along the walls.
- Play: arrows/WASD/joystick move (125 px/s, makes noise: guards within ~70 px + threat come to check, "?"); Shift or a gentle joystick push sneaks (62 px/s, silent). Standing in a closet hides you. E at the terminal → question; lettered drive bays light up in rows 9–16 (below the banner, ≥5 tiles apart, ≥3 from you); stand on one + E to pull it (walking over never picks). Right → exit unlocks, walk out to the next floor; wrong → alarm: every guard rushes to where you are. Last floor ends as soon as the drive is out ("Heist complete!").
- Guards: patrol 4-point routes; flashlight cone (±34°, 105 px + 9/threat, blocked by racks/walls). Seen → chase ("!", ≤0.88× your running speed); lose sight 2.5 s → search ("?", look around 2 s) → back to patrol. Caught = back to the entrance, guards reset, 2.2 s grace; `loseLife` in arcade runs.
- Threat: guards 1 + threat/2 (max 5) per floor, longer/faster cones; sweeping security cameras from 3 (up to 3; a camera that sees you sends the two nearest guards); from 5, searching guards right next to your closet find you.
- Wiring: GAMES entry (name "Data Center Heist", hasLives, inWorldAnswers), registry, GameArt (Flashlight, `.nq-art-heist`), route page, music (D minor spy loop, 104 bpm), tests list.
- Checks: a non-sneaking path bot cleared 3 floors (hack, wrong drive → alarm, right drive, exit; caught 3 times on medium); hard at threat 5 ran with 3 guards and 2 cameras, no errors; type check clean; unit tests 61/61; 272 files, 0 broken imports.
- **All 15 game types are now built.** SQL still to run if not yet done: `sql/arcade-new-games.sql`.

### Polish: how-to-play cards + in-game sound effects (2026-12-06)
- **How to play** (`components/games/howto.ts`, `HOW_TO[game]`): each game's intro screen now shows its own controls as key chips (e.g. Packet Storm: WASD / Mouse / Click-hold / Arrow keys / R / P; Heist: Shift + move = sneak), a touch line, an "Answering:" line for how questions are answered in that game, and a tip. Net CLI keeps its terminal card. The intro's note now says in-game answering keeps the game running (keys 1–6 also pick; matching/ordering pause it) for in-world games, instead of "the game freezes".
- **Sound effects**: scenes call `this.sfx(name)` (BaseAssessmentScene) → bridge `sfx` event → GameRunner → `sfx.game(name)` in `components/games/sfx.ts` (synthesized, quiet, throttled per sound so auto-fire never buzzes; the existing speaker/mute button covers them). Sounds: shoot, hit, explode, power, jump, bounce, break, eat, spotted, alarm, reload, hurt (every hit, also in module runs), threat (each threat level from 2). Wired into Invaders, Boss (incl. laser alarm, firewall break, critical hit), Storm (shots, reload, kills, power-ups), Bit Breaker, Snake, Pong, Heist (spotted, alarm, next floor), Packet Run and Jumper (jump, stomp), Racing (power-ups, oil). Answer correct/wrong/open sounds were already there.
- Checks: intro screen rendered with the Packet Storm card; sounds play when firing/reloading and stay silent when muted (headless WebAudio check); every game booted on hard emitting its sounds with no errors; type check (games) clean; unit tests 61/61; 273 files, 0 broken imports.

### Timed questions + game reworks (2026-12-06)
- **Why:** questions were gating play ("clear the wave → question"), which felt like an interruption. Now most games just run, and questions come on a timer.
- **Timed pacing** (`BaseAssessmentScene`, scenes set `this.timed = true`): a question becomes due on a clock set by the new **Question pace** setting (`pacing`: relaxed = first at 60 s then every 90 s; normal 45/60; intense 30/40). When due, a "?" item appears in the world; the player grabs it when ready, or it opens by itself after 20 s. Next one is scheduled from when the last was finished. Right answers give an in-game reward. When everything is answered: a 20 s final stretch, then the run completes (GameRunner has a 40 s fallback). GAMES flag `timedQuestions`.
- **Subnet Maze → Pac-Man:** 21×21 maze, 4 ghosts with classic chase/scatter targeting, power pellets, tunnel, level up when cleared; "?" at the ghost-house door; right answer frightens the ghosts. Old maze settings removed (difficulty + pace + speed only).
- **Packet Invaders → "Firewall Garden"** (same slug): lane defense, 5 lanes × 9 columns. Cards: node (bandwidth), turret, wall, mine and honeypot (the last two unlocked by answers). Bugs: worm, spam, trojan, ransomware; big waves; one emergency purge per lane. Drifting "?" packet; right = +150 bandwidth; final wave at the end.
- **Botnet Boss:** swarm → elite → boss cycles; capsule "?" to fly into; right answer kills minions / cuts the elite / drops the firewall.
- **Packet Jumper:** walkers on every ground stretch plus flying enemies.
- **Packet Run:** endless runner with drones to duck; routers spawn far ahead only when a question is due; right = 6 s shield. Spacing setting removed.
- **Door Challenge:** every room has a challenge (lasers, turret, drones, crushers, dark room; two at once later) and a keycard; "?" console follows you; right = door opens + 5 s shield.
- **Signal Snake:** levels with wall layouts, portals from level 2, gold packets, power-ups (slow, ghost, shrink), a rival worm from level 3; right = 8 s ghost mode.
- **Ping Pong:** smarter router (predicts wall bounces, reaction delay, aims away, smashes, levels up every 5 of your points), bumpers from threat 4, extra ball from 6; questions at the serve break; right = +1 point and a dazed router.
- **Packet Storm:** continuous waves, malware spawns from warning portals near you; gold "?" node (shoot/touch); right = shield, power-up, full mag.
- **Data Center Heist:** 2 guards + 1 camera from floor 1 (up to 5 and 3); a camera that spots you sends every guard; 3 loot drives per floor open the exit; the terminal blinks when a question is due; right = 6 s EMP, wrong = alarm.
- Also: how-to cards updated, Firewall Garden icon (Sprout), on-screen messages no longer overlap in Firewall Garden. Optional `sql/arcade-rename.sql` updates built-in arcade titles/descriptions.
- Checks: bot played each reworked game to "complete" on intense pace (3 questions each, wrong-then-right answers); all 15 games booted on hard with no errors; type check clean; unit tests 61/61; 273 files, 0 broken imports.

### Admin fixes: force delete, reset-all, unlock rule, Firewall Garden pace (2026-12-06)
- **Force delete a played module game:** the editor's Danger zone now deletes an assessment even when students have played it (type DELETE). Their sessions, answers and per-student progress for that game are erased; XP/points already earned and modules already completed stay. The audit entry records how many sessions were erased. Changing a played game's module/type is still blocked, with a hint to delete and recreate. Deleting a module whose game has attempts tells you to delete the game first.
- **Unlock rule:** a module with no published game assessment can no longer be completed by lessons alone, so the next module stays locked until a game is published for it and passed (`finalAssessments` in `lib/learning.ts`: "none" → passed only if the student already completed it earlier, grandfathered). Unpublishing/deleting/moving a game no longer auto-completes the module for waiting students (`onAssessmentUnpublished` is no longer called; `lib/game-assessments/completion.ts` is unused now). Students see "This module's game assessment isn't ready yet" on the module list and module page.
- **Reset all student progress** (superadmin → Maintenance, type RESET): in one transaction, for every student: deletes game sessions (answers/interruptions cascade), game assessment progress, arcade runs (`game_scores`), lesson check results, lesson + module progress, quiz attempts, badges and notifications; sets XP 0 / level 1 / streaks 0 and leaderboard points + badge count 0. Accounts, sections and all admin content are kept; staff previews kept. Audited as `maintenance.reset_all_progress`.
- **Firewall Garden pacing:** timers run on a field clock that stops while a question is open. First bug at 22 s, only worms in the first minute, spawn gap ~18 s easing to ~7 s over 6 minutes (threat shaves 0.6 s/level, floor 4.5 s), first big wave at 2.5 min (4 + threat bugs, 1.6 s apart, 4 s warning), then every 80–120 s; income +25 every 9 s (was +10 / 6 s); spam slowed 26 → 20 px/s. Easy ×1.25 slower, hard ×0.85. About a third of the old spawn rate (medium: 3, 4, 10, 6… bugs per minute vs 7, 17, 17, 18).
- Checks: syntax pass over every source file; game type check clean; unit tests 61/61; 273 files, 0 broken imports; Firewall Garden bot: 1 bug at a time for the first ~100 s, completes with no errors. (No Next/Drizzle types in the cloud copy, so run `npx tsc --noEmit` locally.)

### Module final games 1–15 from the "Hard" question sets (2026-12-06)
- `sql/module-games-1-15.sql` (optional to run; back up first) creates and publishes one module game assessment per module, found by `module_number`, with the 10 multiple-choice questions + explanations from Modules-1-5/6-10/11-15-Hard.docx (150 questions, one correct choice each, passing score 70%, default game settings, questions placed automatically).
- Games: 1 Network Explorer · 2 Data Center Heist · 3 Packet Jumper (OSI tower) · 4 Packet Run · 5 Bit Breaker · 6 Subnet Maze · 7 Signal Snake · 8 Router Racing · 9 Door Challenge · 10 Firewall Defense · 11 Firewall Garden · 12 Packet Storm · 13 Ping Pong · 14 Packet Run (repeat) · 15 Botnet Boss. No Net CLI (it grades router-config objectives, not questions).
- `replace_existing` (default true) deletes a module's existing game, including student attempts on it, before adding the new one; set false to skip those modules instead. One transaction. A NOTICE flags a module whose title doesn't match the question set.
- Checks: ran on a local Postgres 16 copy of the tables (15 modules, one with a played game): 15 published games, 10 questions / 40 choices / 10 correct each, old game and its attempt replaced; every game's settings pass the app's validator and place all 10 questions.

### Arcade = Net CLI only; login lockout removed (2026-12-06)
- Built-in arcade games are no longer re-created on every Arcade page load (`ensureBuiltinArcadeGames` calls removed from the admin and student Arcade pages; `lib/game-assessments/starter.ts` is now unused). Admin Arcade page copy updated ("Make a game").
- `sql/arcade-net-cli-only.sql` (back up first; deploy the code first): deletes every arcade game (built-in or not, with students' runs on them; points already earned stay) and adds three published Net CLI arcade games with objectives and a scenario in the instructions:
  - **NET CLI - Easy** (10 min, 50 pts, 7 objectives): LAB-R1, G0/0 192.168.10.1/24 described LAN and up, save.
  - **NET CLI - Medium** (15 min, 75 pts, 11): BRANCH-R1, LAN G0/0 192.168.20.1/24 + WAN G0/1 10.0.0.1/30 up, VTY password cisco123 + login, MOTD banner, DHCP pool BRANCH-LAN, default route via 10.0.0.2, save.
  - **NET CLI - Hard** (20 min, 100 pts, 20): HQ-R1, VLAN 10/20, Fa0/1 trunk, Fa0/2–3 access in VLAN 10/20, router-on-a-stick G0/0.10/.20 (dot1q + addresses), ISP G0/1 203.0.113.2/30 + default route, ip routing, NAT overload, DHCP pool STAFF, save.
  - Each set was proved solvable by replaying a model command log through `lib/cli-sim` (7/7, 11/11, 20/20) and none passes on an empty session; the script ran on a local Postgres copy (arcade games replaced, module games untouched).
- Login: the "5 failed attempts → wait 15 minutes" lockout is removed (`login` action). Failed logins are still written to the audit log. Email code expiry (15 min) is unchanged.

### Net CLI scenario pools: a random scenario per run (2026-12-06)
- **Data:** `game_cli_objectives.variant` (0 = in every run, n = scenario n), `game_sessions.cli_variant` (the scenario a run got), `game_assessments.cli_briefings` (jsonb string[], briefing per scenario). Added by `sql/net-cli-scenarios.sql` (`add column if not exists`). **Run that SQL before deploying this code**: every game-session query selects `cli_variant`.
- **Server** (`lib/game-assessments/cli.ts`): `pickCliVariant` picks a random scenario at session start, never the student's previous one; `cliScenario(a, variant)` = shared + scenario objectives (ordered by sort_order, so a shared "save" comes last) and that scenario's briefing (falls back to the instructions). Sessions store the variant; finishing, time-up and results grade against it. `cliObjectiveCounts` counts one run's objectives (shared + first scenario). Games without scenarios work as before (variant 0 only).
- **Client:** the session payload carries `cli: { objectives, briefing }`; GameRunner shows the run's own scenario in the terminal (the intro still shows the game's general instructions). Admin editor lists every objective, labelled "Scenario n: …"; objectives added in the editor are shared (variant 0).
- **Content** (`sql/net-cli-scenarios.sql`): 10 scenarios each for NET CLI - Easy (3 shared + 4 per scenario = 7), Medium (3 + 8 = 11), Hard (3 + 17 = 20), different sites, hostnames, ports, addressing, VLANs, passwords and pool names. The script creates or refills the three games by title (their old runs are cleared; earned points stay). Instructor answer key with every briefing, graded list and a model answer: `NET_CLI_ANSWER_KEY.md`.
- Checks: every scenario's model answer scores 100% through `lib/cli-sim` both from the generator and from the rows read back out of a local Postgres after running the script (twice); using another scenario's answer scores at most 57% / 45% / 40% (pass mark 70%); syntax pass, game type check, unit tests 61/61, 0 broken imports.

### Final assessment, score points, default arcade, time boards, certificate, CLI picture (2026-12-06)
- **Net CLI = final assessment, not arcade.** Net CLI games outside modules (`isFinalTask`, `lib/game-assessments/final.ts`) no longer show on the Arcade page; students get a new **Assessment task** page (`/student/assessment`, nav item) listing them with objectives, time, best score and points. They open only once every published module is complete (`finalUnlocked`, also enforced in `loadPlayContext`). Admin Arcade page labels them "final assessment". The game's Back buttons go to the final assessment page.
- **Points rule** (module games and final tasks): 0 below the pass mark; at or above it, the score's percent of the maximum (module: Settings → module points, default 100; final task: the game's points: Easy 50, Medium 75, Hard 100). A replay only adds the part above the student's best (`pointsForScore`, `pointsTopUp` in `arcade-rules.ts`, unit-tested; stored per session in `points_awarded`). The flat module-completion points in `onModuleCompleted` are removed (XP and badges stay). Intro shows "Up to N points"; results show "+N points" and "X of Y earned on this game". Arcade games keep their daily point runs.
- **Default arcade games** (`sql/arcade-default-games.sql`): all 14 question games published on the Arcade page, each with its own topic and 10 new questions (140 total, none shared with module games, answers shuffled): Network Explorer (devices/topologies), Packet Jumper (OSI/TCP-IP), Subnet Maze (subnetting), Firewall Defense (security basics), Router Racing (routing), Door Challenge (switching/VLANs), Packet Run (cabling/media), Firewall Garden (ports/protocols), Botnet Boss (threats), Bit Breaker (binary/hex), Signal Snake (wireless), Ping Pong (troubleshooting), Packet Storm (IPv6), Data Center Heist (IOS/device security). Replaces other non-CLI arcade games.
- **Time leaderboards** (`lib/speed.ts`, Leaderboard tabs Points / Fastest finish / Fastest runs, with the class/section/everyone scope): Fastest finish = students who completed every published module, ranked by first finished lesson → last module completed. Fastest runs = each student's quickest passing run per module game or final task (pauses excluded). Badges (`sql/time-badges.sql`, also in both seed files and BadgeIcon): **Speedrunner** (top-3 course finish, checked on course completion), **Record Breaker** (game's fastest passing time, checked when graded), **CLI Certified** (certificate earned). Achievements page group "Speed and certification".
- **Certificate** (`/certificate`, outside the app layout): earned when every published final task has a passing run; shows name, course, the three levels' best scores, completion date and an ID; prints on one A4 landscape page ("Print or save as PDF"). Linked from the Assessment task page once earned.
- **CLI picture:** a Net CLI game's cover picture (Details tab, upload) is now "Picture above the objectives": shown at the top of the objectives panel in the terminal, click to enlarge.
- Checks: SQL ran on a local Postgres (arcade defaults: 14 games, 140 questions, 1 correct each; Net CLI and module games untouched); time-board queries checked with sample data (14/15-module student excluded; best passing run picked, pauses subtracted); certificate printed to a 1-page A4 PDF; syntax pass, game type check, unit tests 63/63, 279 files, 0 broken imports.

### Admin: Assessment task page (2026-12-06)
- Admin menu: Curriculum · **Assessment task** · Module games · Arcade games. `/admin/assessment-task` lists the final assessment levels (Net CLI games outside modules) with status, objectives per run, scenario count, time, pass mark, points, players/passers, and Objectives / Details & picture / Preview buttons, plus "Add a level". Editor at `/admin/assessment-task/[id]` (the shared editor).
- `lib/game-assessments/admin-paths.ts` (`adminHomeFor`, `adminHomeLabel`) decides each game's admin home; used by the editor (back link, eyebrow, redirect to its home), the publish/unpublish/delete redirects, the create page (back/cancel, "Create a final assessment level") and the preview's exit link.
- Admin Arcade page no longer lists or offers Net CLI. Details tab for a level: "Points for 100%" with the final-assessment points rule, and "Picture above the objectives".

### Net CLI: a generated topology diagram per scenario (2026-12-06)
- Replaces the uploaded "picture above the objectives" (one picture can't match 10 random scenarios). `components/games/CliDiagram.tsx` draws the run's topology from its own objectives, in a Packet Tracer-like style (white card, blue router/switch/PCs, coloured links, legend, title): Easy = router + LAN switch + PCs ("Single LAN Setup"), Medium adds the ISP cloud with the WAN /30 and next hop, VTY and DHCP notes ("Branch Router Setup"), Hard = ISP + router-on-a-stick trunk to SW1 with sub-interfaces and two VLAN PCs with access ports, networks and gateways ("Router-on-a-Stick Setup"). Shown at the top of the objectives panel; click to enlarge.
- The upload is gone for Net CLI levels (Details tab no longer shows it; admin list button is "Details"); CoverField is back to the arcade-cover version only.
- Checks: all 30 scenarios rendered to SVG and inspected (no overlaps after spacing fixes); syntax pass, 0 broken imports.

### Seconds between questions (2026-12-06)
- The "Time between questions" choice (relaxed / normal / intense) is now **Seconds between questions**, a number field (5–600, default 60) for every timed game (key `questionGap`). The first question comes after that many seconds of play and then one every that many seconds; paused time doesn't count; a waiting question still opens by itself 20 s later.
- Old saved games keep their pace: `normalizeSettings` maps a stored `pacing` of relaxed / normal / intense to 90 / 60 / 40 s, and the scene does the same if it ever sees the old key. No SQL needed.
- Checks: unit test for typed values, range and the old-value mapping (games tests 10/10, all 64 pass); Ping Pong and Signal Snake at 11 s showed a question due at 11–12 s of play, no errors; game type check clean.

### Sign-in page and home page: game count and names (2026-12-06)
- The sign-in pages' patch panel squeezed every game name into one row under the ports, so with 15 games the names overlapped, and the copy still said "Eight games". `PatchPanel` now shows the 14 question games (Net CLI is the final assessment) with a numbered list of names in 2–3 columns under the panel; `gameCountWord()` writes the count ("Fourteen"), so headings follow the game list. Home page: "{N} games, always open", the module-path step, and the arcade grid use the same list and mention the Net CLI final assessment.

### Players pick difficulty; one NET CLI with levels and topologies; hero Assessment page (2026-12-08)
- **Difficulty on the start screen (all games with a difficulty):** Easy / Medium / Hard (Firewall Defense: Easy / Normal / Hard) buttons on the intro; the admin setting is renamed "Default difficulty" and is the pre-selected one; the last pick per game is remembered in the browser. Client-only and safe: no game's question slots depend on difficulty (checked for all 13), and it never changes the pass mark or points.
- **One Net CLI game with levels** (`lib/cli-levels.ts`): `game_assessments.cli_scenarios` (jsonb, per scenario `{ level, title, briefing }`, index = variant). Levels: Easy 10 min / 50 pts, Medium 15 / 75, Hard 20 / 100. The student opens `/games/net-cli/<id>?scenario=N` (a topology) or `?level=easy` (random in that level); the server validates it (`startGameSession` → `startSession(…, cli)` → `pickCliVariant`), a restart keeps the same topology, the time limit and points are the level's (`limitSecondsFor`, `maxPointsFor(a, variant)`), and points/"passed" are counted per level (`awardScorePoints` sums only that level's runs). A levelled game opened without a pick sends students to the Assessment task page. Certificate: every level passed (plus any other published final task); certificate rows show Easy / Medium / Hard.
- **`sql/net-cli-one-game.sql`**: adds the Net CLI columns if missing, removes "NET CLI - Easy/Medium/Hard" (and their runs), creates/refills **NET CLI** with the same 30 tested scenarios (1–10 Easy, 11–20 Medium, 21–30 Hard) and topology names (Lab A, Clinic … Stadium); each level's shared objectives are copied into its scenarios. Run before deploying.
- **Student Assessment task page** is now a hero: big title, points and levels passed, a large topology diagram, then "1. Choose a level" (cards with time, topologies, points, passed/best) and "2. Pick a topology" (a card per topology with its generated diagram; "Surprise me" for a random one). Locked until every module is complete (progress shown). Other Net CLI tasks admins made appear below as "More assessment tasks".
- **Admin Assessment task page** shows NET CLI's levels (topologies, minutes, points each); editor objective labels read "Easy · Clinic: …".
- Checks: SQL ran twice on a local Postgres (one NET CLI, 10 topologies per level); all 30 scenarios read back from the database grade 100% with their model answers, save last; syntax pass, 0 broken imports. Full type check not possible in the cloud copy (run `npx tsc --noEmit`).

### NET CLI: pick a topology first, then the level (2026-12-08)
- Three topologies (`CLI_TOPOLOGIES` in `lib/cli-levels.ts`), each naming the device the student configures: **Inter-Switch Connectivity** (SW1: trunks to neighbour switches, VLANs, access ports), **Router-to-Switch Integration** (the router: LAN to the switch, WAN, DHCP, router-on-a-stick, NAT), **Star Topology** (the hub switch: PC access ports, VLANs, uplink trunk to the router, port speed). Scenario metadata gains `topology`.
- `sql/net-cli-one-game.sql` regenerated: 27 scenarios = 3 topologies × 3 levels × 3 sites (Easy 7 objectives, Medium 11, Hard 15–17). A run with `?topology=…&level=…` gets a random site of that pair (`variantsOfLevel(a, level, topology)`); levels keep their own time and points and are passed on any topology. Easy variants differ in ports too, so one memorised answer doesn't pass another site.
- Student page: hero, then **1. Pick a topology** (three large cards with diagrams, the device you configure) and **2. Choose how hard** (Easy / Medium / Hard cards with time, tasks, points, passed/best and a Start button).
- Diagrams: `CliDiagram` takes `topology` and draws an Inter-Switch layout (SW1 with trunks to SW2/SW3 and VLAN PCs), a Star layout (hub switch, PCs around it, router uplink) or the router layout; a "you configure" tag marks the student's device. The terminal and the page pass the run's topology.
- `NET_CLI_ANSWER_KEY.md` regenerated for the 27 scenarios. Admin labels read "Star Topology · Easy · Computer lab: …".
- Checks: every scenario's model answer 100% through `lib/cli-sim`, from the generator and from the rows read back after running the SQL twice on a local Postgres (3 per topology × level); no answer passes another site of the same topology and level; all 27 diagrams rendered and inspected; syntax pass, 0 broken imports.
- Admin preview of NET CLI: the Preview tab shows a topology × level grid of preview links (`?preview=1&topology=…&level=…`, random site of that pair) instead of one random "Play preview". Other games' previews already show the Easy / Medium / Hard picker on the start screen.
- Student Assessment task page is now three URL-driven steps: a big NET CLI panel (huge title, points, levels passed, one large **Start assessment** button, locked with module progress until every module is done) → `?step=topology` (three topology cards with diagrams) → `?step=level&topology=…` (Easy / Medium / Hard cards, each with Start). Back / Change topology links; works without JavaScript.

### Admin: NET CLI managed per level
- `/admin/assessment-task` now shows **Easy | Medium | Hard** tabs (`?level=`) for the NET CLI game (`NetCliManager.tsx`). Each tab has its own time limit and points form (`saveLevelSettings` → new `game_assessments.cli_levels` jsonb `{easy:{minutes,points}}`; defaults 10/50, 15/75, 20/100 via `levelConfig`). Under each tab, the three topologies list their sites (diagram thumbnail, title, task count, briefing) with Edit / Duplicate / Delete and **+ Add site**.
- New scenario editor `/admin/assessment-task/[id]/scenario` (`?v=N` edit, `?level=&topology=` new): topology, level, site name, briefing, task rows (kind, interface with datalist, values; reorder/remove; live per-row checks) and a fixed "save the configuration" last task; a sticky live `CliDiagram` preview plus objectives list. Rules in pure `lib/cli-scenario-rules.ts` (`checkTask`, `checkScenario`, `expandIface`): name, briefing ≥ 20 chars, at least one real task, valid ports/IPs/masks/VLANs/speeds, no duplicates. All 27 shipped scenarios pass the rules unchanged.
- Server actions in `admin/assessment-task/actions.ts`: `saveScenario` (replaces the variant's objectives and its `cli_scenarios` entry in one transaction), `duplicateScenario` ("Copy of …" at a new variant), `deleteScenario` (removes objectives, leaves a `null` slot so variant numbers stay stable), `saveLevelSettings`; each writes an audit entry and revalidates the admin and student pages.
- `limitSecondsFor` and `maxPointsFor` / `finalTasksFor` read per-level minutes and points from `cli_levels`. The game editor's questions tab for NET CLI now points to "Manage Easy / Medium / Hard" instead of the flat objectives list.
- SQL: `sql/net-cli-levels.sql` (adds `cli_levels`, idempotent `if not exists` for the other NET CLI columns). Run it before deploying.

### Fix: NET CLI kept reopening the same run
- Cause: `startSession` returned any open session for the game, so a student who left a run and then picked another topology or level got the old scenario back until it expired.
- Now (Net CLI only) the open run is resumed only if it matches the pick (`matchesChoice`: same site, or same level and topology). Otherwise an untouched run (no commands typed) is set aside as `interrupted`, not counted, keeping its attempt number; a run with commands typed is closed as `abandoned` and graded as it stands. Then a new run starts with the new pick.

### Notifications v2 (the bell) and manual enrollment
- **SQL:** `sql/notifications-v2.sql` adds `notifications.kind`, `dedupe_key`, `subject_user_id`, `group_count` and a unique index on `(user_id, dedupe_key)`. Run it before deploying. Idempotent.
- **`lib/notify.ts`** is the one way to write notices: `notify(userIds, {title, body, link, kind, key, subjectUserId, at})` (a `key` makes it once-per-person, so repeated requests can't duplicate), `notifyGrouped` (one row per person per key that counts events and re-marks itself unread), `unnotify`, recipients (`instructorOf`, `adminIds`, `studentIds`), `unreadCount`, `visible()` (a notice with a future `created_at` stays hidden until then). Notifying never throws into the calling action.
- **Bell:** `components/app/NotificationBell.tsx` replaces the header link with a dropdown: unread count badge, 8 latest, per-kind icons, time ago, click = mark read + open its link, "Mark all as read", "See all". Polls `bellFeed()` every 30 s while the tab is visible and on focus. All layouts use `unreadCount()`; the notifications page and the student dashboard filter with `visible()`. "Clear read" keeps setup warnings.
- **Events:** student registers → their section's instructor (name, email, course · section, time; opens `/instructor/students/<id>`); instructor registers → admins; module game / final task: all attempts used → instructor (grouped per day), passed final level and certificate → instructor, ≥3 focus losses in one attempt → instructor (`notices.ts`, `FLAG_AFTER`), cooldown → student notice scheduled for when the retry opens; fastest time → previous record holder told, new record / top-3 time → instructor (grouped per day), course top-3 finisher → instructor (`speed.ts`); all modules done → student "final assessment unlocked" and instructor; module published / game published → every active student (once per item; a game of a hidden module stays quiet); admins: published module without a published game (checked when an admin's bell loads; removed when fixed); admin enrolls students → one bundled notice to the section's instructor.
- **Student page** `/instructor/students/[id]`: details, approve / reject / verify for pending accounts, course progress, every graded game with status, best %, attempts, and **Reset attempts** (`resetGameAttempts`: failed attempts stop counting, student is told). Roster names link here; a **Needs help** filter lists students out of attempts (`lib/game-assessments/roster.ts`).
- **Manual enrollment:** "Add students" on the instructor roster (`/instructor/students/add`, their own section) and on admin Users (`/admin/users/add`, pick a section that has an instructor). One student, or paste a list (one per line, comma / tab / semicolon, header row skipped; `lib/enroll.ts`). Accounts are active, role student, email verified; existing emails are skipped; each row reports Added or why not; temporary password typed once for everyone or generated per student (shown once, copy / CSV). Up to 100 per batch, bcrypt cost 10.
- Checks: syntax pass, 0 broken imports, roster parser tests (incl. 29 rows), migration run twice on Postgres, dedupe / future-visibility / stuck / setup queries verified on sample data, existing unit tests pass. App type check still to run (`npx tsc --noEmit`).

### MAC Table Rush: the first skill game (no questions)
- **Skill games** are graded on play instead of questions. `GameInfo.skill = { noun, short }` marks one; `lib/skill/index.ts` maps the game to its pure rules (`rounds(difficulty)`, `grade(seed, log, pass, defaultDifficulty)`). The scene emits each decision as a bridge `log` event; GameRunner keeps them in the existing `cli_log` column (saved every ~1 s, sent on finish / time-up). The server rebuilds the run from the **session id** (the seed) and grades the log, so nothing scored comes from the browser but the choices. Engine: `isSkill` / `usesLog` / `gradeSkill`; no question placement; expired runs count only if a decision was made. Admin: no questions needed to publish; the Questions tab explains it; lists show "N frames per run".
- **MAC Table Rush** (`games/mac-table-rush`, rules in `lib/skill/mac-rush.ts`): the player is SW1. Each frame arrives on a port, the switch learns its source MAC (the table row lights up), then the player forwards (port key / click), floods (F) or drops (D) before the per-frame timer runs out. Wrong or late shows the right action and why (`explain`). Easy: 4 PCs, 18 frames, 12 s. Medium: 5 PCs + SW2 with 3 PCs on port 6 (filter cases), 24 frames, 9 s. Hard: 8 ports, a spare port, SW2, entries age out after 9 frames, a PC moves ports mid-run, 30 frames, 7 s. Log format: `d:<difficulty>`, then `<frame>:<port|F|D|T>`; first decision per frame counts. Score = right / frames.
- SQL: `sql/mac-table-rush-1-type.sql` (enum value; run alone first), then `sql/mac-table-rush-2-game.sql` (publishes it as an arcade game, 70% pass, 50 points per run). Both idempotent.
- Checks: rules tested over 600 generated runs (all five cases occur, deterministic per seed, perfect log = 100%, junk entries ignored); scene rendered in Chromium on all levels; a full Easy run played by key presses ended the game by itself and its log graded 17/18 with the one deliberate mistake; game code type-checks; existing unit tests pass.

### New module games, one per module (v2)
- Plan (user-approved): each module gets its own action game with the module's topic built into the gameplay, no question screens; each module switches over when its game ships (old game kept as a retired draft). 1 Net Strike (Contra) · 2 Mega Admin (Mega Man) · 3 Stack Climber (Donkey Kong) · 4 Cable Climber (Mario) · 5 Bit Blaster (Galaga) · 6 ARP Bomber (Bomberman) · 7 Collision Crossing (Frogger) · 8 Gateway Tanks (Battle City) · 9 Frame Hero (Guitar Hero) · 10 Packet-Man (Pac-Man) · 11 Subnet Slicer (Fruit Ninja) · 12 Hex Invaders (Space Invaders) · 13 Ping Sonar (submarine) · 14 Packet Fighter (Street Fighter) · 15 Server Kitchen (Overcooked).
- `sql/module-games-v2-types.sql`: registers all 15 enum values (run once; user ran it). Each game adds itself to `schema.ts`, `ASSESSMENT_GAMES`, `GAMES`, registry, art, music, how-to and its `/games/<slug>` route when it ships.

### Net Strike (Module 1, Networking Today)
- Contra-style run-and-gun for 1–2 players on one keyboard (P1 A/D, W or Space, F; P2 arrows + L/Enter, joins by pressing them; touch: joystick + Interact). Zones: Home (SOHO) → Office LAN → ISP/WAN → Internet, then the Botnet Core boss in the data center. Bots, turrets on one-way platforms, pits; dying only costs time (respawn, no game over). Power-ups are Module 1's defenses: Firewall (blocks one hit), Antivirus (spread shot), IPS (rapid fire), VPN (6 s invulnerable).
- Graded part (`lib/skill/net-strike.ts`): packets labelled with Module 1 threats (virus, worm, Trojan, spyware, adware, zero-day, DoS, data interception, identity theft, threat actor) or normal traffic (email, video call, cloud backup, online class, VoIP, BYOD, IoT…). Shoot threats, let good traffic pass. Log `k:S` / `k:P`; the server rebuilds the packets from the session id. Easy 18 / Medium 24 / Hard 30 packets; about half are threats, so shooting everything or nothing fails a 70% pass mark. Wrong calls show why. The boss arena opens once every packet is called; beating the boss ends the run. Shuffles are Fisher–Yates (never `sort`) so every browser builds the same run as the server.
- `GameInfo.skill.touch` shows the touch joystick for skill games that use it.
- `sql/module-01-swap.sql`: detaches Module 1's current game (kept as a "(retired)" draft with its sessions) and publishes Net Strike in its place with the same pass mark, attempts, cooldown, restarts and fullscreen rule (time limit at least 10 min if one was set). Idempotent; tested on Postgres.
- Checks: full headless playthrough (all 18 packets called, boss beaten, game ended itself; server grade 11/18 = the game's own count); type check of game code; unit tests; 0 broken imports.

### Net Strike v2: Contra rebuild, neon, "right defense" grading
- User feedback on v1: felt like questions (text labels), not like Contra, couldn't shoot (F). Rebuilt; user chose neon style and "right weapon for the threat" grading.
- Contra controls: WASD/arrows move + aim in 8 directions, ↓ prone, ↓+K drops through ledges, J shoot, K somersault jump, L / 1–4 switch defense; P2 arrows + . shoot, / jump, , switch (joins on those keys); gamepads (A jump, X/B shoot, Y switch); touch joystick + Interact + tap a defense icon. One hit kills, 3 lives, free continues (dying costs time, never the grade). R/S/B/1UP capsules (flying pods and drops). Grunts run in (some from behind) and hop gaps, wall turrets aim, bridges blow up piece by piece, raised blocks, one-way ledges. Boss: the botnet gate (two cannons, then the core; Firewall hits the core 3×). Screen lock: the camera won't scroll past a live threat.
- Grading (`lib/skill/net-strike.ts`, v2): guns = Module 1 security solutions (AV, FW, IPS, VPN). Threats: virus, worm, Trojan, spyware → AV; threat actor, DoS swarm → FW; zero-day → IPS; data interception → VPN. Right defense 3 damage, wrong 1 ("RESIST"); a worm hit wrong copies itself; a Trojan flies as a near-identical capsule (tiny horse inside) until shot or approached. **The first defense that hits a threat is its grade**; got away = X. Log `<k>:<AV|FW|IPS|VPN|X>`. Easy 12 / Medium 16 / Hard 20 threats, each defense needed equally often, so one gun alone scores 25%. New threat types get a one-line intel banner (what it is, not what stops it); after each threat the feed says what stopped it or what should have.
- Neon art (`textures.ts`, all baked-glow canvases): glowing soldiers with frames (stand, run ×4, somersault, prone) and a separate aimed gun, neon city per zone (houses, towers, lattice towers + cables, globes, server racks), perspective-grid floors, drifting network constellation.
- `module-01-swap.sql` fixed for `ga_kind_module_chk` (retired game becomes an unpublished arcade draft) and now describes v2; `net-strike-preview.sql` adds an admin-only draft copy.
- Checks: game code type-checks; full headless runs reached and beat the boss (complete fired); weapon grading matches the scene; unit tests pass.

### Net Strike: bridge fixes
- Blown bridges now lose only their middle two pieces (a 128 px hole; a full jump clears ~195 px), so a bridge can always be crossed.
- Respawning near a pit or blown bridge drops you on its far side instead of behind it (`respawnX`).

### Mega Admin (Module 2: Basic Switch and End Device Configuration), Mega Man style
- Files: `lib/skill/mega-admin.ts` (rules + grading), `games/mega-admin/` (`AdminScene.ts`, `stages.ts`, `textures.ts`, `index.ts`), route `app/games/mega-admin/[assessmentId]`, registry, schema enum (already in `module-games-v2-types.sql`), games.ts entry (skill: switches, touch), howto, music, GameArt `nq-art-mega`. SQL: `module-02-swap.sql` (same pattern as Module 1, time limit at least 900 s if one was set), `mega-admin-preview.sql`.
- Weapons = IOS modes: User EXEC `Switch>`, Privileged EXEC `Switch#`, Global config `(config)#`, Interface/line `(config-if)#`. Start with User EXEC only; each boss unlocks the next (Enable Man → #, Config Man → (config)#, Port Man → (config-if)#, Rogue Admin is the final boss). Modes change one step at a time with the real command shown (enable / configure terminal / interface vlan 1 up; disable / exit down). The hero changes colour with the mode, like Mega Man.
- Graded: config bots stand in the path behind a barrier. 14 kinds, each a picture of the problem: ping, traceroute, locked crown (enable) → U; unsaved config (copy run start), mystery config (show run), frozen (reload) → P; nameless (hostname), open privilege (enable secret), silent login (banner motd), plain-text passwords (service password-encryption) → G; dark port (no shutdown), no address (ip address on the SVI), open console / open remote line (line passwords) → I. First mode that hits a booted bot is its grade; log `<k>:<U|P|G|I>`. Right mode: 3 pellets or 1 charged shot; wrong mode: "% Invalid input detected", still fixable (so nobody gets stuck), graded wrong.
- Balance: easy 12 / medium 16 / hard 20 bots, 25% per mode; stage 1 has none (only one mode), later stages only ask for unlocked modes. One mode alone = 25%; "always the newest mode" ≈ 33–45%.
- Mega Man parts: run, variable jump, ladders (ladder tops are one-way floors), slide (↓ + jump, needed for low tunnels), pellet cap 3 + charged shot, 28-tick energy bars, Mets that hide under their hats, homing drones, wall blasters, spikes, pits, appearing/disappearing blocks, checkpoints, energy/1UP drops, boss shutter door + bar fill-up + "YOU GOT …" screen. Bosses have a weakness (the mode the previous boss gave). Free continues. 2 players (P2 joins with . / ,), gamepads, touch (joystick, Interact, ▼ ▲ on the mode strip).
- The scene restarts per stage; the run (bots, answers, stage, lives, modes) lives on the scene. A reloaded session resumes at the stage of the first unanswered bot.

### Net Strike + Mega Admin: immune threats, chasing threats, painted art
- User feedback: wrong-gun threats still died, threats could pass by, and the art was "just squares" (wanted Contra-level detail, and the same for the other games).
- Net Strike: wrong defense = 0 damage ("IMMUNE"); after the first wrong hit the feed says what stops it, so the player can finish it (the grade is already the first hit). Threats never get away: the virus, DoS swarm and the eavesdropper (now a spider bot on a tap line) follow the player; anything that slips off screen or falls comes back ("IT'S BACK"); a Trojan capsule reveals itself before it can leave. Big explosions get a fireball.
- Mega Admin: config bots are immune to the wrong mode ("% Invalid input detected", plus which mode it needs, once).
- Art: `games/core/paint.ts` (shading helpers: gradients, outlines, limbs, glints). `net-strike/enemies.ts` paints the commandos (bare-armed, headband, vest; P1 blue/green, P2 red/orange), the rifle (tinted per defense), soldiers, hooded attacker, virus (eye + spikes), worm (segments, mandibles), Trojan horse on wheels, spyware eye drone, DoS bat-bots, zero-day glitch crystal, spider eavesdropper, falcon capsules and power-up badges, turrets, the fortress gate and its core, fire. `mega-admin/art.ts` paints the hero per mode (Mega Man shape and colours), Mets, drones, blasters, the switch bots (ports + LEDs), the four bosses, projectiles, items, door and blocks. Painted at 2× and shown at scale 0.5 (bodies sized in 2× frame units); the old outline versions were removed from each `textures.ts`.
- Checks: both games type-check; Mega Admin full run (all stages, bosses, complete) passes with a wrong-mode hit leaving the bot at full HP; Net Strike run: wrong first hits logged, threats then killed with the right gun.

### Module 2 is now Console Quest (Mega Admin removed); single player only
- User: Mega Admin was too close to Net Strike (both side-scrolling shooters) and a low tunnel looked impassable (it needed a slide). Wanted every module game to be a different genre that fits its module, and no 2-player games (individual assessments). Mega Admin removed entirely (code, route, SQL preview, tests); `module-02-swap.sql` turns any leftover 'mega-admin' row into Console Quest in place.
- New lineup (one genre per module, fitted to the topic): 1 Contra (done), 2 top-down dungeon (done), 3 Tetris (layers), 4 racing (media), 5 Galaga (number systems), 6 Bomberman (ARP), 7 Frogger (data link), 8 tower defense (router config), 9 rhythm (Ethernet frames), 10 Pac-Man (network layer), 11 Fruit Ninja (subnets), 12 endless runner (IPv6), 13 sonar sub (ICMP), 14 fighting (transport), 15 Overcooked (application).
- Console Quest (`lib/skill/console-quest.ts`, `games/console-quest/`: `QuestScene.ts`, `rooms.ts`, `art.ts`, `icons.ts`): the dungeon is the switch. Floor 1 Switch> (lobby), 2 Switch#, 3 Switch(config)#, 4 Switch(config-if)#; stairs down type enable / configure terminal / interface vlan 1, stairs up disable / exit, an "end" pad on floors 3–4 goes to #. Broken devices queue in the lobby (3 at a time, picture of the problem + name); pick up a job (E), carry it to a floor, run it at that floor's terminal. First floor tried = grade (log `<k>:<U|P|G|I>`); a wrong floor says "% Invalid input detected" and which mode the job needs, then it can be finished on the right floor. Easy 8 / medium 12 / hard 16 jobs, 25% per mode. Action: sword, three hearts, beetles that spit sparks when lined up, bats, rogue bots that chase, live-port floor tiles on floor 4 (shock on/off), heart and bit drops; no lives (a death reconnects you in the lobby, job kept). After the last job the Rogue Admin appears (teleports, orb rings, bats); beating it completes the game. Painted top-down art at 2×.
- SQL: `console-quest-1-type.sql` (adds the type; run alone first), `module-02-swap.sql` (rewritten), `console-quest-preview.sql`. `module-games-v2-types.sql` header updated with the new lineup.
- Net Strike: 2-player join removed (single player).
- Checks: Console Quest type-checks; headless run: stairs change floors, every job carried and run (one deliberately on the wrong floor → graded wrong, still finishable), boss beaten, complete fired, status ✓ 7 ✗ 1. Unit tests (catalogue + grading incl. "only the first try counts") pass; 320 files, 0 broken imports; swap SQL tested on local Postgres for both paths.

### One-paste SQL for the module games
- `sql/module-games-all.sql`: registers the types (net-strike, console-quest), `COMMIT;` (new enum values must be committed before use; with it the whole file runs as one paste), then the Module 1 and Module 2 swap blocks. Idempotent; tested as a single query string on local Postgres (fresh, repeat, and with a leftover Mega Admin draft). Each new module game gets appended here.

### Module 3: Stack Drop (falling-block puzzle)
- `lib/skill/stack-drop.ts`, `games/stack-drop/` (`DropScene.ts`, `art.ts`, `index.ts`), route, registry, schema enum `stack-drop`, games.ts (skill: pieces, touch), howto, music (original arpeggio tune), GameArt `nq-art-stack` (Layers icon), tests (catalogue + grading).
- The well (16×20) is four lanes = the TCP/IP layers (Application, Transport, Internet, Network Access; headers show a picture + OSI layers). 26 labels: protocols (HTTP, DNS, DHCP, SMTP, FTP, TCP, UDP, IPv4, IPv6, ICMP, Ethernet, Wi-Fi), PDUs (data, segment, packet, frame, bits), addresses (port number, IP, MAC), OSI layers (presentation, session, transport, network, data link, physical). Each layer equally often (25%); shapes from a 7-bag; labels cycle per layer.
- Grade: the lane a piece locks in (average column of its cells); log `<k>:<A|T|I|N>`; hold doesn't change a piece's index. Wrong lane → the piece locks as cracked "malformed" blocks + a line saying where it belongs and why. Rows clear across all lanes (each ships an encapsulated ETH|IP|TCP|DATA|FCS frame); topping out flushes the top 12 rows (no game over). Ghost piece, hold, next ×4, lock delay, DAS, wall kicks, gravity speeds up every 4 pieces. Easy 16 / medium 24 / hard 32 pieces.
- Block colours follow the shape, never the layer, so colour gives nothing away.
- SQL: `module-03-swap.sql` and `module-games-all.sql` rebuilt with Module 3 (types + 3 swaps; tested twice on local Postgres).
- Checks: type-checks; headless run to complete (log + status match), a row clear verified; unit tests pass; 325 files, 0 broken imports.

### Module 4: Signal Racer (3D-style arcade racer)
- `lib/skill/signal-racer.ts`, `games/signal-racer/` (`RaceScene.ts`, `art.ts`, `index.ts`), route, registry, schema enum `signal-racer`, games.ts (skill: gates, touch), howto, music, GameArt `nq-art-racer` (Gauge icon), tests.
- Pseudo-3D road (segments projected from the camera, OutRun-style): curves, hills, rumble strips, roadside sprites scaled by distance and cropped behind hills, rivals, position, speedometer, auto-accelerate (↓ brakes), grass slows you.
- Places (9): factory/EMI → STP, city to city 40 km → single-mode fiber, cable TV → coax, desk → UTP, laptops moving → Wi-Fi, earbuds → Bluetooth, campus 500 m LED → multimode fiber, battery sensors → Zigbee, city-wide wireless → WiMAX. Wrong options per place are only ones that clearly don't fit (no fiber offered next to STP at the factory, no single-mode next to multimode on campus), so each gate has one right lane; test checks exactly one right lane per gate.
- Each place: two billboards (picture + title + hint), its scenery (factories with sparking motors, houses with cable boxes, offices, campus, radio towers, people with laptops), then a gantry with four lane signs (medium picture: cable cross-sections, fiber core laser/LED, radio waves) + an "AHEAD" strip in the HUD with the lanes left to right. Lane at the gantry = grade (`<k>:<MEDIUM>`). Right: boost + why. Wrong: TV static + 62% top speed for that stretch + which medium and why.
- Easy 9 / medium 12 / hard 15 gates (every place before any repeats). SQL: `module-04-swap.sql`; `module-games-all.sql` now Modules 1–4 (tested twice on local Postgres).

### Signal Racer fixes (user feedback)
- Road seams: slices now painted far→near with a 1 px overlap (the green lines across the road are gone). The view fills the window (no black bars); HUD placed inside the visible area.
- "How would I answer it": a lane picker just above the car (four boxes = the road's lanes left to right, "▼ YOUR LANE" on the current one), a distance countdown on the AHEAD line, and an instruction line. Billboards smaller and further from the road.

### Module 5: Bit Blaster (Galaga-style shooter)
- `lib/skill/bit-blaster.ts`, `games/bit-blaster/` (`BlasterScene.ts`, `art.ts`, `index.ts`), route, registry, schema enum `bit-blaster`, games.ts (skill: targets, touch), howto, music, GameArt `nq-art-blaster` (Rocket icon), tests.
- Rounds: target value (3–252) shown in one base; the formation (easy 5 / medium 6 / hard 8 aliens) shows values in another (dec→bin, bin→dec, hex→dec, dec→hex, hex→bin, bin→hex, every kind before repeats). Decoys are near misses (one bit flipped, ±1, ±10, ±16, nibbles swapped); exactly one alien matches (tested). Easy 10 / medium 14 / hard 18 rounds.
- First labelled alien hit in a round = its grade (log `<k>:<value>`); the round continues until the right one is hit (a wrong alien is replaced by a new decoy). Each round re-encodes the formation (digits scramble, then settle; hits during that are ignored, not graded). Every alien has its own column (rows staggered) so none can hide behind another (found in testing: with a grid, back-row targets were unreachable). Unlabelled diving drones fire at you and are never graded; 3 ships, free continue.
- Art (2×): fighter, bee and moth aliens (flapping), green drone, starburst explosions, two-layer starfield, a planet.
- SQL: `module-05-swap.sql`; `module-games-all.sql` = Modules 1–5 (tested twice).

### Net Strike fix: enemies stuck at walls (user report)
- Grunts and walking threats (hacker, worm, trojan) stood still against the raised blocks: they only jumped at gaps, and grunts always ran one way.
- Now (shared `walk()` in StrikeScene): grunts turn to chase the nearest player (0.7 s turn delay); all walkers jump up steps and walls, jump gaps in the direction they move, hop up when the player is on a higher floor nearby, and jump if they haven't moved for 0.6 s. Next to the player on the same floor they stop and fight (standing frame). Tested: a grunt climbs over the zone-1 step and drops down to reach the player; one from behind turns and follows.

### Direction change (user, 2026-12-18): "doing" games, not "choosing" games
- User doesn't want games that feel like picking an option (lanes, the right alien, the right weapon). Rebuild as games where the answer is built/done: Signal Racer → **Cable Crew** (done below), Bit Blaster → flip-the-bits (shoot bit-place aliens to build the number), Stack Drop → build the PDU (wrap data in headers in encapsulation order, unwrap on receive), Net Strike → stays Contra but defenses are done in the level (VPN tunnel over the tapped cable, drag the infected PC to quarantine, close the firewall port, rate-limit the flooded gate, patch the server). Modules 6–15 to be designed the same way.
- Module 8 changes from tower defense to a FNAF-style night shift (type router config to keep doors/lights/cameras up until 6 AM).

### Module 4: Cable Crew (replaces Signal Racer as the module game)
- `lib/skill/cable-crew.ts`, `games/cable-crew/` (`CrewScene.ts`, `art.ts`, `index.ts`), route, registry, schema enum `cable-crew`, games.ts (skill: links, touch), howto, music, GameArt `nq-art-cable` (Cable icon), tests (incl. `testLink` rules).
- Top-down office floor (26×16 tiles, 3 m per tile): server room (spool shelf UTP/STP/coax/MM/SM fiber, AP crate, patch panel), two offices with 8 desks, a motor room (all EMI), corridor with the lift motor's EMI strip, lobby (TV + street CATV box), warehouse (roaming scanner workers), Building B exit (+300 m), ISP conduit (+30 km).
- Jobs (easy 6 / medium 8 / hard 10): desks, motor-room controller, Building B, ISP (medium+), lobby TV, warehouse. First job is always a desk. For each: take a spool, plug in at the start, walk the cable (tile-by-tile; stepping back reels in), press Space at the target. Copper: crimp view (swap 8 wires into T568B, then CRIMP). Coax/fiber: connector animation.
- `testLink` order: LONG (medium max: UTP/STP 100 m, coax 500, MMF 550, SMF 40 km) → PORT (desk/emi RJ-45, TV F-connector, uplinks fiber; UTP in the motor room reports NOISE) → NOISE (UTP through EMI tiles) → NOAP (warehouse without an access point) → PIN → OK. Log `k:RESULT` on the first test only; `f:k` when the job finally passes (resume point). Failed links are pulled out and rebuilt.
- Rats (medium 1, hard 2) go for the cable being laid and chew it (cut back to that tile; walk back to the ✂ to splice on). Walking into a rat shoos it. Time only, never the grade.
- Tested: full easy and medium runs (deliberate PORT and PIN fails graded, complete fires), rat chew + splice, screenshots. SQL: `module-04-swap.sql` now switches Module 4 to Cable Crew (Signal Racer kept as a retired draft); `module-games-all.sql` registers `signal-racer` too (EXTRA_TYPES) so old rows stay valid. Tested twice on local Postgres (from Signal Racer → Cable Crew).

### Module 5: Bit Blaster reworked to "build the number" (2026-12-18)
- The formation is now 8 aliens = the bit places 128 … 1 (nibble gap in the middle). Shooting an alien flips its bit (lit = 1, place label and 0/1 under each). The target lock shows a decimal number (IPv4 octet in an address, subnet-mask octet, plain number) or a hex byte (MAC address byte, 0x.., IPv6 byte) with its context. Build it, then TRANSMIT (↓ / S / Enter, gamepad B, joystick down, or the TRANSMIT button).
- First transmit per round = grade (log `k:value`, same format and grader as before). Wrong: shake + explanation (place-value breakdown or nibble breakdown), bits stay, fix and transmit again (not graded). Right: register clears bit by bit, next number.
- Rounds (`makeRounds`, new seed salt `bit-blaster2`): easy 8 decimal; medium 10 (4 hex); hard 12 (6 hex). First round is always a small decimal. Distinct targets; ~15% of decimal ones are mask octets.
- Drones, lives, free continue unchanged. Camera now leaves room for the page HUD at the top.
- SQL: every module swap now refreshes the game's description/instructions when the module already uses that game (`keep_text_current` in the generator; not Module 2's custom file). `module-games-all.sql` tested twice locally.
- Tested: full hard run (deliberate wrong transmit graded, fix accepted) and easy run (complete fires); screenshots.

### Module 3: Stack Drop reworked to "build the PDU" (2026-12-18)
- New game, same slug: a crane game. `lib/skill/stack-drop.ts` (stages, pieces, `judge`, `pduName`, grading), `games/stack-drop/DropScene.ts` and `art.ts` rewritten (packet factory: crane rail + claw, conveyor rollers, discard bins, painted layer-coloured pieces generated with their text, scenario card with PC/S1/R1/server icons, HOLD and NEXT boxes).
- Each packet: the app's data (HTTP, HTTPS, DNS, SMTP, FTP, TFTP) on the conveyor; pieces come down in a jumbled order. Drop on the data's left end (headers), right end (Ethernet trailer) or a bin. data → segment → packet → frame, then it ships (and the receiver's decapsulation is narrated). Decoys: the other transport (TCP/UDP), a frame to the server's MAC when it's remote (must go to the gateway's MAC), a frame to R1 when the server is local, an IP header to the gateway. Remote packets add a router stage: R1 re-frames the same packet (new Ethernet header to the server's MAC + trailer); decoys there: a new IP header, the old R1 MAC header, a transport header.
- Falling order is always sortable with one hold slot (at most one needed piece one step early; EH/ET either order) — tested by a 3000-seed fuzz and in the unit test.
- Grading: every piece is one decision, first resolution only (`k:OK|NO`); wrong attaches bounce, binned needed pieces come round again. easy 4 packets (1 decoy per stage), medium 5, hard 6 (2 decoys). Conveyor drifts on medium (±50) and hard (±80). World 1100×600.
- SQL: module-03-swap text refreshed (description/instructions update when Module 3 already uses Stack Drop). Tested twice locally. Headless runs: medium and hard complete, deliberate wrong graded.

### Module 1: Net Strike reworked: defense stations instead of weapon guns (2026-12-18)
- No more weapon switching (1–4 / L and the weapon HUD are gone). One gun (orange tracer; R/S power-ups still work) for soldiers, turrets, pods and the boss. Bullets can't stop a graded threat: they knock it back (and a shot worm sometimes copies itself, max 3 parts).
- When a graded threat is on screen, four painted defense stations drop in across the view (`stations.ts`: Antivirus kiosk, Firewall brick gate with lever, IPS sensor mast, VPN tunnel arch), shuffled every time, with name labels. The screen holds still while they're down. Stand at one and press J / Interact (fire button): 0.38 s charge ring, then a tall beam (±100 px) hits every graded threat in range. First defense that hits a threat = its grade (same log `k:AV|FW|IPS|VPN|X`, grader unchanged). Right → threat destroyed; wrong → "IMMUNE", knocked away, lesson line. A beam with nothing in range is "MISSED" and not graded.
- Threat movement tuned so they come within range of a player at a station: spyware and the eavesdropper hover ±80 px (switching sides), zero-day teleports within ±150 px.
- Tested headless: rig appears, a deliberate wrong station is graded wrong, the right one resolves, threats in order. SQL: Module 1's description/instructions refreshed in `module-01-swap.sql` / `module-games-all.sql`; tested twice locally.
- All four reworks requested on 2026-12-18 are done (Cable Crew, Bit Blaster, Stack Drop, Net Strike).

### Net Strike: back to the weapon-switching version (user, 2026-12-18 14:04)
- User played the defense-station version and preferred the old Contra ("the new one feels more like choosing an option"). Restored `StrikeScene.ts` to the weapon-switching version (with the walking-enemy fix kept), plus its texts in games.ts, howto.ts, the skill comment and `module-01-swap.sql` / `module-games-all.sql`. `stations.ts` is no longer imported (left on disk: deleting needs permission).
- Also fixed: duplicate `Cable` import in `GameArt.tsx` (broke the dev build); a TS7022 in the Stack Drop unit test; admin Module games list now uses the full page width (`data-wide` + `has-[[data-wide]]:max-w-none` in AppShell) with a tidier table (module badge, game + tagline, "12 threats"/"8 questions", updated + created, actions never wrap).

### Console Quest: quest giver NPC (user, 2026-12-18)
- Jobs no longer just appear in the lobby. Ma'am Lia (senior network admin; painted NPC with headset, glasses, lanyard and a ticket clipboard, idle animation) stands in the lobby at spot 1 with a quest marker: gold "!" = a quest to give, grey "?" = one in progress, gold "?" = ready to turn in.
- Talk (E / Interact): a typed-out dialogue box with her portrait. Offer page ("Quest 3 of 8: Nameless switch (the library switch) · Problem: …") → [E] Accept / [J] Not yet. Accepting wheels the device in next to her and gives you the job. Running it at a terminal is graded exactly as before (first floor tried). Then go back to turn it in: thanks + reward (+5 bits right first time, +2 otherwise) and the next quest offer. After the last turn-in she warns about the Rogue Admin and the boss starts.
- One quest at a time. Grading and log format unchanged. Tested headless: all 8 easy quests through the NPC (deliberate wrong floor graded wrong), boss starts after the last turn-in.

### Module 6: Broadcast Bomber (Bomberman, Address Resolution) (2026-12-18)
- `lib/skill/arp-bomber.ts` (seeded LAN: R1 gateway .1, S1 .2, six named hosts with IPv4/IPv6/MACs; rounds local / remote / v6; `lesson`; grading), `games/arp-bomber/` (`BomberScene.ts`, `art.ts`, `index.ts`), route, registry, schema enum `arp-bomber`, games.ts (skill: frames, touch), howto, music, GameArt (`Bomb` icon, `nq-art-bomber`), tests.
- 15×13 maze (40 px tiles) + right-hand panel (round, the packet's destination, PC-A's address/gateway, the ARP / neighbor cache with expiry seconds, lives/bombs/range). Devices on fixed cells: PC-A (start), R1, S1, H0–H5; crates on ~half the floor; storm bugs (easy 2, medium 3, hard 4) roam and kill on touch; free continue.
- Bomb = ARP request (broadcast "FF:FF", 2 s fuse, range 2, chain reactions, crates drop +bomb/+range/speed). Every device the blast reaches replies: "ARP reply: <MAC>" (or NA on IPv6 rounds) into the cache for ttl (easy 60 s, medium 40, hard 28). Walk into a device carrying the frame: needs a live cache entry (else "ARP first", ungraded). First delivery per round = grade (`k:R1|S1|H0..H5`). Remote destinations share the last octet with a LAN host (trap). Wrong → lesson; deliver to the right one to continue.
- Rounds: easy 6 (3 local, 3 remote), medium 8 (+2 IPv6), hard 10 (+3 IPv6).
- SQL: `module-06-swap.sql` (Module 6 → Broadcast Bomber; old game kept as a retired draft); `module-games-all.sql` now covers Modules 1–6. Tested twice locally. Headless medium run: complete, deliberate wrong (S1) graded wrong.

### Module 5: Binary of the Dead replaces Bit Blaster (user, 2026-12-18)
- User didn't like Bit Blaster and picked "Binary of the Dead" from four no-options ideas (typing shooter, Bit Bricks platformer, Vault Breaker heist, Byte Builder stacker).
- `lib/skill/binary-dead.ts` (zombies: value + from/to base over 6 conversion pairs; easy 10 zombies, 2 pairs, 26 s walk, 1 at a time; medium 14, 4 pairs, 22 s, 2 at once; hard 18, all 6 pairs, 18 s, 2 at once; warm-up values ≤31 then ≤127 then ≤255; `parseTyped`, `working`, grading), `games/binary-dead/` (`DeadScene.ts`, `art.ts`, `index.ts`), route, registry, schema enum `binary-dead`, games.ts, howto, music (E-minor groove), GameArt (`Skull`, `nq-art-dead`), tests.
- Painted server-room corridor at night (racks, ceiling lights, EXIT sign; anchored at the vanishing point and scaled to cover wide screens), three zombie-process looks (hoodie, IT lanyard, suit and tie) with glitch eyes and a PID tag, no gore (they dissolve into 0s and 1s), a blaster with muzzle flash and beam, hearts with free continue, flickering lights.
- Typing: keyboard (0–9, A–F, Backspace, Enter/Space) or the on-screen keypad (only the digits of the target base + ⌫ + FIRE). The nearest zombie is the target. No per-digit feedback. First shot = grade (`k:value`), a bite before any shot = `k:X`. A miss shows the working and pushes the zombie back a little; type it right to drop it.
- SQL: Module 5 → Binary of the Dead (Bit Blaster kept as a retired draft; `bit-blaster` stays in EXTRA_TYPES). Tested twice locally; headless medium run: complete, deliberate miss graded.

### No answers during play; a review at the end (user, 2026-12-18)
- Module games are final assessments, so a mistake now only says it was wrong; the working is shown after the run in a shared review (`src/games/core/review.ts` → `showReview(scene, bridge, items, total, onDone)`: one card per mistake with what the player did, what was right and why; pages; ← → / Enter / Space / E / Interact / buttons). `complete` is emitted only after the player finishes the review. Nothing changes the grade.
- Net Strike: wrong gun → "does nothing to it, try another defense"; escaped / wrong-first messages without the lesson. Review: threat, first defense, right defense, what the threat is and what the defense does.
- Console Quest: wrong floor → "can't run that job, try another floor". Review: quest, floor tried, right mode, problem and the command.
- Stack Drop: wrong drop → "wrong move" (bounced / binned / comes round again). Review: piece, what you did, where it belongs, why.
- Cable Crew: the tester only says FAIL · NO LINK (all LEDs red, no pinout or reason). Review: work order, medium + length (+AP), what works, the tester's reason.
- Binary of the Dead: a miss / a bite shows no answer. Review: number, what you typed, the answer, the working.
- Broadcast Bomber: wrong device → "isn't the right device". Review: frame, device you chose, right device, the lesson.
- Headless: each game's review appears at the end and `complete` fires only after Finish.

### Module 6: Packet Courier replaces Broadcast Bomber (user, 2026-12-18)
- User didn't see how Bomberman connected to Module 6 (and in Bomber every device answered a broadcast, which isn't how ARP works). Picked "Packet Courier" from three ideas.
- `lib/skill/packet-courier.ts` (seeded town: 10 houses with IPs/MACs/family names + the post office = R1 gateway .1; parcels local/remote, remote ones share a house's last octet as a trap; `whoHas`; `lesson`; grading `k:PO|H0..H9`), `games/packet-courier/` (`CourierScene.ts`, `art.ts`, `index.ts`), route, registry, schema enum `packet-courier`, games.ts, howto, music, GameArt (`Truck`, `nq-art-courier`), tests.
- Top-down town (1280×760): ring road with sidewalks, lane markings and crosswalks, highway east to "OTHER TOWNS", parks; 5 houses above the top street and 5 below the bottom street (IP + family name labels), the depot (PC-A) in the middle, the post office at the east. Traffic (easy 2, medium 3, hard 4 cars) loops the ring road; bumping costs time. Grass slows the van. The HUD sits over the middle-block parks (parcel card + PC-A config, notebook, megaphone bar with keypad) so no house is covered.
- Megaphone = ARP request: type an IPv4 (digits and dots, keyboard or keypad) and Enter / SHOUT. Rings sweep the town; every house wobbles (heard it); only the owner of that IP answers ("That's me! MAC") into the notebook (ttl easy 75 s, medium 55, hard 40). Nobody answers an address that isn't on the street. Hand over (E / Space / Interact) only at a door whose MAC is known; first hand-over per parcel = grade; wrong door → "isn't where this parcel should go" (no answer); review at the end. Next parcel: back at the depot.
- Easy 6 parcels (3 remote), medium 8 (4 remote), hard 10 (6 remote). SQL: Module 6 → Packet Courier (Broadcast Bomber kept as a retired draft; `arp-bomber` in EXTRA_TYPES). Tested twice locally; headless easy + medium runs complete, deliberate trap delivery graded wrong.

### Module 7: Frame Hero, a Guitar Hero-style rhythm game (user, 2026-12-18)
- User picked the rhythm game ("like guitar hero"). `lib/skill/frame-hero.ts` (seeded chart at 120 BPM: 16-beat sections, each on one link (hub, switch, wireless, serial); 2 chords per section plus bad-FCS frames in some; rhythm notes fill the rest; grading `k:n` = how many of the moment's notes were played, first time only), `games/frame-hero/` (`HeroScene.ts`, `art.ts`, `index.ts`), route, registry, schema enum `frame-hero`, games.ts, howto, music (rock riff at 120 BPM), GameArt (`Guitar`, `nq-art-hero`), tests.
- Painted concert stage (truss, spotlights, speaker stacks, crowd), perspective highway with scrolling beat lines, 4 lane-coloured fret buttons (D F J K / 1–4 / arrows; gamepad X A B Y; tap a lane), frame gems (header | data | FCS), a cracked red "CRC ✗" gem, and a device for the link on stage (hub, switch, access point, two routers on a serial cable). Serial sections dim the middle two lanes (two routers only).
- Graded moments: chord on hub / wireless (half-duplex) → play exactly one; chord on switch / serial (full-duplex) → play both; CRC ✗ → don't play. Right = "★ CLEAN" + combo, wrong = "✗ LINK ERROR" (no reason shown). Review at the end. Rhythm notes: PERFECT / GOOD / MISS, combo ×2/×3/×4.
- Easy 14 moments (6 sections, ±170 ms, ~53 s), medium 18 (7, ±150 ms, ~61 s), hard 22 (8, ±130 ms, ~69 s). A reload replays the song; earlier moments keep their first try.
- SQL: `module-07-swap.sql`; `module-games-all.sql` now covers Modules 1–7. Tested twice locally (module 7 inserted in the test DB). Headless: easy run played right → 14/14; hard run played wrong → 0/22, review shown, `complete` only after Finish.

### Module 7: Frame Forge replaces Frame Hero (user, 2026-12-18)
- User felt the rhythm game was far from Module 7 (the content was only a few moments in a song). Picked "Frame Forge" (Overcooked-style frame workshop) with the addresses printed for the player, so it doesn't repeat Module 6's ARP/next-hop idea.
- `lib/skill/frame-forge.ts` (seeded orders: packet host → R1 → R2 → host over 3 links from Ethernet LAN / wireless LAN / serial WAN, IPv4 or IPv6, some arrivals at routers damaged; items per order: frame hop 0, recv R1, frame hop 1, recv R2, frame hop 2; right frames ETH·TO·FROM·type·DATA·FCS, WIFI·TO·FROM·(type)·DATA·FCS, PPP·type·DATA·FCS; recv CHK.STRIP / CHK.BIN; `lesson`, `describe`, grading), `games/frame-forge/` (`ForgeScene.ts`, `art.ts`, `index.ts`), route, registry, schema enum `frame-forge`, games.ts, howto, music, GameArt (`Hammer`, `nq-art-forge`), tests.
- Painted workshop (diamond-plate floor, hazard stripes, sign), stations: shell racks (Ethernet / 802.11 / PPP), TO and FROM tag printers (print the hop's device + MAC, or the serial interface on a WAN hop), IPv4 / IPv6 stamp bins, workbench (3 tiles), CRC machine (seals an open frame with the FCS, or checks an arrived one: CRC ✓ / ✗), stripper (takes off header + trailer; the packet waits in its tray), bin (a binned arrival is sent again), animated inbound belt, ship chute. Worker in coveralls and hard hat, 4 directions.
- Tile-step movement; use the faced station. Bench builds left to right in the order pieces are added. Shipping logs the frame (first ship per hop); a wrong frame is "REJECTED" with no reason and the packet comes back (up to 2 bounces, then it goes through). First handling of an arrival logs CHK.STRIP / STRIP / CHK.BIN / BIN. Timer per order only for score.
- Easy 3 orders (15 items, 1 damaged), medium 4 (20, 2), hard 5 (25, 4). Frame Hero stays registered as a retired draft (`frame-hero` in EXTRA_TYPES).
- SQL: `module-07-swap.sql` → Frame Forge; `module-games-all.sql` covers Modules 1–7. Tested twice locally (Frame Hero became a retired draft). Headless: easy played right → 15/15 (incl. damaged frame binned and resent); medium played wrong → 0/20, review shown, `complete` only after Finish.

### SQL cleanup (user, 2026-12-18)
- Deleted the per-module swap files and the old type/preview scripts that `sql/module-games-all.sql` now covers: module-01…07-swap.sql, console-quest-1-type.sql, module-games-v2-types.sql, console-quest-preview.sql, net-strike-preview.sql. From now on each new module game only updates `sql/module-games-all.sql`.

### Frame Forge: practice order (user, 2026-12-18)
- A fresh run (nothing logged yet) starts with a 10-step practice order, never graded and never logged: a bobbing yellow arrow points at the next station and the ticket panel says what to do (take a shell, put it on the bench, add a piece, add the packet, pick the frame up, seal it at the CRC machine, ship it, take the frame that arrives, check it, strip or bin it). It teaches what each station does and the flow, never which pieces a link needs (practice ships any frame). "Skip practice ▶" button. Late practice arrivals are dropped when order 1 starts. Howto tip mentions it.

### Module 8: Night Shift (user, 2026-12-18)
- Five Nights at Freddy's-style, first-person from the chair (user agreed). `lib/skill/night-shift.ts`: a small IOS simulator for R1 (G0/0 192.168.1.1, G0/1 192.168.2.1, S0/0/0) and S1 (VLAN 1 192.168.1.2): user/priv/config/interface/line modes, abbreviations, `do`, ?, hostname, enable secret/password, service password-encryption, banner motd, line con 0 / vty 0 4 password + login, ip address / ipv6 address / no shutdown / description, ip default-gateway (S1), show running-config / startup-config / ip interface brief / ip route / ipv6 interface brief / interfaces / version, ping, copy run start / write. Tickets: DOWN, WRONGIP, CONSOLE, VTY, ENABLE, ENCRYPT, BANNER, SWGW, IPV6, HOSTNAME + SAVE (power cut at 5:30 AM: R1 reboots into startup-config). Easy 5+1, medium 7+1, hard 9+1; gremlin creep 95/80/66 s.
- Log: `d:`, `c:R:<cmd>` / `c:S:<cmd>` (≤34 chars), `<k>:FIX|LATE` when a ticket closes. The server replays the commands and checks each ticket's config at its marker (the client's FIX/LATE isn't trusted). A reload replays the log and resumes after the last closed ticket.
- `games/night-shift/` (`ShiftScene.ts`, `art.ts`, `index.ts`): 1800-wide painted room panning with the mouse at the edges / A D (hallway door + DOOR/LIGHT buttons on the left, desk with laptop + fan + mug, server rack with the console cable, cable-duct vent + buttons on the right), shutters, camera tablet (Space; CAM 1 lobby, 2 west hall, 3 wiring closet, 4 cable duct, 5 network status with the open tickets), the laptop console (T; R1 / S1 tabs, Shift+Tab, Tab completes, ↑↓ history, Ctrl+Z = end, Esc), four PG gremlins (Linkless, Port Crawler, Phantom, Auditor), power (doors, lights, tablet drain it; at 0% doors open, laptop still works), jump scare on a breach (ticket counts as not fixed), 6 AM end → review (fix + why) → complete.
- GameRunner: skill games can set `typing: true` (P no longer pauses while typing), and the "answered" count only counts graded entries (`/^\d{1,3}:/`), not `d:`/`c:`/`f:` lines.
- SQL: Module 8 → Night Shift in `module-games-all.sql` (old Module 8 question game kept as a retired draft). Tested twice locally. Headless: commands typed with the real keyboard fix tickets (gremlin flees), door/light/cams/scare/power cut/6 AM/review all run; server replay of the same log gives the same 2/6.

### Practice rounds for every module game (user, 2026-12-18)
- User (an admin) found the games hard to follow: every module game now opens a first run (nothing logged yet) with a sample task that is never graded or logged. Shared helper `src/games/core/practice.ts` (`Practice`: step panel "PRACTICE · NOT GRADED · STEP n OF m" at the top of the view or in a box, a bobbing yellow arrow, "Skip practice ▶", each step finishes itself when done; `onFinish` starts the real run). Step checks also accept later progress, so a fast player can't get stuck.
- Net Strike: move + jump, switch defenses, then a practice virus (Antivirus stops it; the wrong gun says which one does). Console Quest: talk to Ma'am Lia → practice job "Mystery config" (show running-config) → stairs to floor 2 (Switch#) → terminal. Stack Drop: a practice HTTP packet built piece by piece (TCP, IP on the left, UDP decoy to the bin, Ethernet header left, trailer right). Cable Crew: practice work order to Desk 1 (UTP spool → patch panel → walk → terminate → crimp in T568B, order listed → tester explains). Binary of the Dead: practice zombie 5 → binary (101), can't bite. Packet Courier: practice parcel for a house (shout its IP → its MAC goes in the notebook → drive to its door → E). Frame Forge: practice turned into a worked example (an Ethernet hop: shell, TO, FROM, IPv4, packet, seal, ship, check, strip). Night Shift: clock stopped; look around, door, tablet, then `enable` and `show ip interface brief` on R1; the console and power are reset after.
- Practice items use negative indexes / their own objects; logs and the review only ever hold the real run. Howto tips mention the practice round. Headless: all 8 start in practice with only `d:` logged and hand over to the real run on Skip; Binary of the Dead and Night Shift practices played through with the keyboard; graded runs re-checked (Night Shift 2/6 server = game, Frame Forge 15/15).

### Frame Forge: Overcooked-style kitchen, option B (user, 2026-12-18)
- User wanted it to look like Overcooked, smaller, and no packet sitting there from the start; picked layout option B from two mockups. Map is now 12×8 tiles at 64 px (was 20×11 at 48), defined once in `art.ts` (`MAP`): counters all round the edge, a counter wall with the 2-tile workbench down the middle (walk round the gap at the bottom), shell crates top left, TO/FROM printers and IPv4/IPv6 stamps top right, CRC + stripper bottom left, bin bottom right, INBOUND hatch on the left wall, SHIP hatch on the right wall.
- Look: cream/mint checker kitchen tiles, chunky wooden counters, vertical chopping-board workbench, a rounder worker. Any empty counter holds one thing (put down / pick up with E), like Overcooked.
- The order's packet no longer waits anywhere: it's called in at the INBOUND hatch when the player wants it (`pendingPacket`). A frame arriving at a router lights the hatch (small icon + light) until it's called in. HUD re-laid out for the narrower kitchen; practice texts, hints and howto updated. Headless: easy run 15/15, practice screen checked.

### Night Shift: closing the laptop without Esc (user, 2026-12-18)
- Esc also takes the browser out of fullscreen (which pauses the game), so the console now has a "✕ Close laptop" button, and clicking anywhere outside the laptop closes it too (Esc still works). Header, howto and practice texts updated ("close the laptop first" on the look-around and door steps). Shared practice panel: in a narrow box "Skip practice" sits under the text instead of over the step counter.

### Module alignment pass against the module document (user, 2026-12-18)
- User asked whether each game matches its module and wanted every module game to be a different genre. Checked each game against `ALL-modules-Netquest.docx`.
- Cable Crew: multimode fiber limit 550 m → 500 m (the module's figure). Stack Drop: DNS removed from the app pieces (DNS over UDP is only taught in Module 14); apps are now HTTP, HTTPS, SMTP, FTP, TFTP.
- Console Quest (Module 2), Binary of the Dead (5) and Night Shift (8) already match their modules and are kept.

### Module 1: Net Defense replaces Net Strike (user, 2026-12-18)
- Net Strike only covered security threats (1.8). Net Defense is a tower defense game covering 1.1–1.8: `lib/skill/net-defense.ts` (18 towers: antivirus, firewall, IPS, VPN, backup link, QoS, PC, server, switch, access point, cable, DSL, cellular, leased line, intranet, extranet, cloud, powerline; 16 pads; 19 wave kinds, each with its pad and right towers, e.g. DoS → firewall or IPS at the edge, video calls → QoS at the router, a cabin with no jacks → powerline). Easy 8 waves (no build timer), medium 11 (45 s), hard 14 (30 s); ~40% threats.
- `games/net-defense/` (`DefenseScene.ts`, `art.ts`, `index.ts`): painted company network board (office, server room, Wi-Fi, edge, branch, home, field, cloud), toolbar with hover tips, click a tower then a pad (4 coins), click a built tower to sell (+4), Start wave (Space/Enter). Threats walk the links; wrong builds let them through (health 5, free continue). Log `d:`, then `k:TOWERS` on the pad when each wave starts ("3:FW+IPS" or "NONE").
- Practice: one virus wave in 4 steps (read the wave, pick Antivirus, put it on the office pad, start). Not logged; pads and coins reset after.
- Net Strike stays registered as a retired draft (`net-strike` in EXTRA_TYPES). Headless: easy played right 8/8 after completing the practice.

### Module 7: Frame Express replaces Frame Forge (user, 2026-12-18)
- Frame Forge only covered frame fields and FCS (6.3, 6.1.3). Frame Express is a railway dispatcher that also covers topologies, duplex and media access control (6.2). `lib/skill/frame-express.ts`: lines HUB (half duplex, CSMA/CD), SWITCH (full), WIFI (half, CSMA/CA), SERIAL (full, PPP); orders of 2 hops (easy, 3 orders) or 3 hops with the serial WAN in the middle (medium 3 orders, hard 4); damaged arrivals 1/2/3. Items: train per hop, send per half-duplex hop (CLEAR on a hub, CTS on wireless), recv per router (CHK.STRIP / CHK.BIN). Items 13 / 19 / 26.
- `games/frame-express/` (`ExpressScene.ts`, `art.ts`, `index.ts`): ticket card, line map (hub = one shared track with side branches, switch and serial = double track, wireless = radio dots + access point), yard with arrivals track and build siding, car buttons (3 engines, TO, FROM, IPv4, IPv6, cargo, FCS caboose, uncouple), signal box (line activity lamp, Request to send, clear-to-send lamp, SEND TRAIN). Sending on a busy hub = collision; wireless without CTS = lost (both return to the siding and count as the send's first try). A wrong train is rejected up to twice without a reason. Review with short "Ethernet › TO › FROM › …" lines.
- Practice: 12 steps on a hub then wireless order (Ethernet train car by car, send while clear, check FCS, unload, 802.11 train, request to send, send on CTS). Not logged.
- Frame Forge stays registered as a retired draft (`frame-forge` in EXTRA_TYPES). Headless: easy played right 13/13; medium played wrong 2/19, server grade = game; practice played through step by step.

### Module 6: Packet Courier gets IPv6 Neighbor Discovery (user, 2026-12-18)
- Module 6 (9.3) covers ICMPv6 ND. Every house now also shows an IPv6 address (2001:db8:acad:10::<n>); the last 2 / 3 / 4 parcels (easy / medium / hard) are IPv6, one local and one remote at least, remote ones on another /64 with the same interface ID as a trap.
- New keys NS (or N: a Neighbor Solicitation for the parcel's address, the owner answers with a Neighbor Advertisement) and RS (or R: a Router Solicitation, the post office answers with a Router Advertisement). Answers go in the neighbor cache, shown in the notebook under the ARP entries; an IPv6 parcel can only be handed over at a door in the neighbor cache. Grading and log format unchanged.
- Practice grows to 6 steps: the IPv4 parcel, then an IPv6 parcel (NS → drive → E), then RS. Headless: practice played through, then easy 6/6 with both IPv6 parcels.

### SQL (2026-12-18)
- `sql/module-games-all.sql`: Module 1 → Net Defense, Module 7 → Frame Express; `net-strike` and `frame-forge` added to the extra types so the retired drafts stay valid. Tested twice locally: modules 1–8 published, Net Strike and Frame Forge kept as "(retired)" drafts.

### Module 1: Net Defense rebuilt as a lane tower defense (user, 2026-12-18)
- User: the first version felt out of place and not like a tower defense (put the right tile on the right pad). Rebuilt as a real lane TD: threats walk a winding path from THE INTERNET to the SERVERS; 18 build spots beside it plus a "2nd link" spot by the servers.
- `lib/skill/net-defense.ts` rewritten: 6 defenses (Antivirus/antispyware 10, Firewall 10 (hits 3 at once), IPS 14, VPN 12, QoS 8 (slows everything in range, no damage), Backup link 12 (2nd-link spot only)), upgrades to level 3 (8, 12), sell for half. 6 threats (1.8): viruses and worms → AV, spyware and adware → AV, threat actors → FW, DoS floods → FW, zero-day attacks → IPS (they pop out of an "unknown hole" 42% along the path), data interception → VPN. A wrong defense shows IMMUNE. Waves: easy 8, medium 10, hard 12; each threat introduced on its own first (virus first, then a seeded order), then mixes; 1/2/3 waves (never the first 3) bring a crew that cuts the main cable halfway through: with a backup link the servers stay up (fault tolerance, 1.6), without it they lose 5 lives. Lives 20 (back to 10 if they run out).
- Graded: each wave once, held (nothing reached the servers, servers stayed up) or not. Log `k:H` / `k:L.<KINDS>` (+`CUT`); builds `b:spot:T`, `u:spot`, `s:spot` and `c:coins.lives` after each wave so a reload rebuilds the defenses. Review: what got through, what stops it, why.
- `DefenseScene.ts`: path walking, range rings (hover a spot while placing, or a built defense), beams, HP bars, kill coins, wave bonus, build during waves, 1×/2× speed, upgrade/sell popup, cut-cable sparks and the second link lighting up. HUD card kept below the runner's progress pill.
- Practice (enemies 1.8× faster): pick Antivirus, place it, send the wave, then a threat actor shows IMMUNE and the player builds a Firewall. Not logged; defenses, coins and lives reset after.
- Headless: practice played through (only `d:` logged); bot that builds the right counters plays easy 8/8 held; restore from a log rebuilds the defenses, coins and lives and skips the practice. SQL description updated (tested twice locally).

### Frame Express: layout fixes (user, 2026-12-18)
- Ticket card moved below the runner's progress pill; Check FCS / Unload cargo / Scrap it now sit under the arrivals track (they covered the arriving engine); the practice panel moved to the empty strip under the line map (it covered R1 and the tracks).

### Practice rounds: spotlight tutorial in every game (user, 2026-12-18)
- User: arrows were hard to follow and the tutorial box was too small. `games/core/practice.ts` now dims the whole screen except a spotlight (pulsing gold frame) on the thing to use, with a large panel (19px text) placed beside it on the side with more room. Steps take a `focus` rect (world coordinates); older `at` points become a box via the `spot` option. Steps with neither don't dim (free-movement steps). Clicks still go through. Net Defense uses exact rects; Binary of the Dead, Cable Crew and Packet Courier got tuned `spot` sizes; Packet Courier's first step spotlights the keypad.

### Module 7: Collision Course replaces Frame Express (user, 2026-12-18)
- User found Frame Express too static ("just trains"). Collision Course is a top-down stealth game: you ARE the frame, carrying a packet across a building one link at a time.
- `lib/skill/collision-course.ts`: reuses Frame Express's routes and right frames (`makeOrders` with its own seed salt). Items per order per link: "frame" (first frame taken onto the link) and "send" for half-duplex links (HUB: CLEAR/BUSY, WIFI: CTS/NOCTS). Easy 10 items, medium/hard more (3-link orders add the serial WAN).
- `games/collision-course/` (`CourseScene.ts`, `art.ts`, `index.ts`): painted level per order (office rooms with desks, plants, rugs and lamp light; router rooms with server racks; a concrete hub corridor with cable trays, hazard edges and side corridors to other offices; a café-style wireless hall with tables and couches; a data-center switch aisle with lane arrows; a catwalk over a night city for the serial WAN). Wardrobe panel builds the frame piece by piece (header, TO, FROM, type, packet, FCS); the frame's pieces trail behind the bot. Hub: line-activity lamp, NPC frames use carrier sense too; entering while busy = collision (shake, jam signal, thrown back, random backoff). Wireless: R / button = request to send, access point grants clear to send when the air is quiet; entering without it = caught. Switch/serial: full duplex, traffic in the other lane. Noise sparks corrupt the frame: the next device's FCS check fails and it's sent again. Guards reject a wrong frame (up to twice). Routers strip the frame and keep the packet.
- Practice (5 steps, spotlights): wardrobe, build an Ethernet frame, cross the hub when clear, build an 802.11 frame at R1, request to send and cross on the clear to send.
- Bug found and fixed in testing: right after a delivery the next order's first link was being logged.
- Frame Express stays registered as a retired draft (`frame-express` in EXTRA_TYPES). SQL: Module 7 → Collision Course, tested twice locally.

### Module 9: Switch Rush (user, 2026-12-19)
- New Module 9 (Ethernet Switching) game, the user's pick: a top-down action game inside a 6-port switch (PC-A…PC-F behind ports P1–P6).
- `lib/skill/switch-rush.ts`: `makeRun` (seeded hosts with 00-60-2F-… MACs, 2 or 3 shifts with at least one store-and-forward and one cut-through day: NOISY → SF (discard frames with errors), VOIP → SF (needed for QoS on converged networks), FAST → CT (lowest latency); frames per shift 7/6/8 with arrival times, destinations: known/unknown unicast, broadcast FF-FF-FF-FF-FF-FF, multicast 01-00-5E… / 33-33…; damaged frames only on NOISY days). Right handling (`rightFor`): damaged on an SF day → DROP; broadcast/multicast → FLOOD; unicast in the table → that port; else FLOOD (unknown unicast). The table is what was learned from frames handled before (in log order; LOST frames teach nothing), so the grader replays the log in order. Log: `m<s>:SF|CT` when a shift opens, `<k>:P1…P6|FLOOD|DROP|LOST`. Items: frames + shifts (easy 16, medium 21, hard 27).
- `games/switch-rush/` (`RushScene.ts`, `art.ts`, `index.ts`): painted switch interior (circuit-board floor with traces, ASIC chips, port doors with plates, host bays with desks outside, MAC address table board, FLOOD pad, FCS scanner, discard bin, method lever); reuses Collision Course's bot and furniture painters (now exported from `collision-course/art.ts`). Frames queue at their port (buffer 3/3/2; a full port loses the next frame). E grabs (learns the source on the board), and with a frame: port door = send, FLOOD pad, bin = discard, scanner = CRC check (0.9 s; in SF mode a frame can't leave unchecked). Brief per shift, lever, Enter / Open the ports. Mid-shift reload keeps the shift's method.
- Practice (6 spotlight steps, cut-through): grab at P2 and see it learned, flood the unknown unicast, forward the reply from P5 out P2, flood a broadcast, flip the lever. Not logged; table cleared after.
- Headless: practice played through (only `d:` logged); easy right 16/16; medium all-flood + wrong methods 6/21, server grade identical.
- SQL: Module 9 block added to `module-games-all.sql` (the old Module 9 question game is retired as a draft). If a database has no Module 9 the block skips with a notice instead of failing. Tested locally twice (with an old Module 9 game in place).
- Collision Course practice fix (user, 2026-12-19): step 2's spotlight stayed on the closed wardrobe panel's spot. The wardrobe steps (2 and 4) now spotlight the panel only while it's open, else the wardrobe; closing an unfinished frame during practice says what's missing (header first / the packet / FCS last). The message line draws above the tutorial dim. Practice replayed headless end to end (only `d:` logged).
- Spotlights on every practice step in every game (user, 2026-12-19): `practice.ts` steps can pin their panel (`panel`), and pinned panels stay on screen. Added spotlights where a step had none: Night Shift (the controls hint, the door and its buttons, following the room's pan and pointing at the screen edge when it's off screen; the CAMERAS tab, then the camera buttons; the laptop, then the terminal screen with the panel in the side column), Cable Crew (the crimp panel and the tester), Console Quest (the stairs on this floor), Net Defense (the firewall you built). Checked on screen.

### Module 10: Hop Runner (user, 2026-12-19)
- New Module 10 (Network Layer) game, the user's pick: a pseudo-3D 4-lane runner. The player is an IPv4 or IPv6 packet leaving its source host (Collision Course's bot) on a neon highway; gates across the road are forwarding decisions.
- `lib/skill/hop-runner.ts`: `makeRun` builds journeys (easy 5, medium 6, hard 7: one LOCAL, one IPv6, one loopback on medium/hard, the rest remote across 1–3 routers). Host gate lanes: ITSELF (loopback) / LOCAL network / DEFAULT GATEWAY (8.4.1–8.4.3). Router gates show a `show ip route` / `show ipv6 route` table with L, C, S, O, D and S* codes (8.5.2, 8.5.6), interfaces G0/0/0, G0/0/1, S0/1/0, and lanes G0/0/0 · G0/0/1 · S0/1/0 · DROP. Cases: a plain match, longest match (a /16 or /48 on another interface plus a default, 8.5.1), default route only (8.5.3), no route on hard (DROP), and TTL traps (the packet arrives at its last router with TTL / hop limit 1: DROP, 8.2.2 / 8.3.4). Gate counts are fixed per difficulty: 11 / 14 / 18. Log `<g>:LO|LOCAL|GW|G0|G1|S0|DROP`; graded on the first lane at each gate.
- `games/hop-runner/` (`RunScene.ts`, `art.ts`, `index.ts`): painted synthwave sky with a data-center skyline, perspective road with scrolling lanes, light posts, gate arches with lane signs (the host gate's 4th lane is a wall), the packet header panel (version, TTL / hop limit, protocol, source, destination) and the next router's routing table. ← → lanes, ↑ / Space jump, ↓ slide. Noise canisters (jump), collision bars (slide) and other packets (dodge) cost integrity but aren't graded (best effort). Road colour changes per hop (copper / fiber / wireless: media independent). A wrong lane loses the packet and the gate comes round again (ungraded retry); TTL drops by 1 at each router.
- Practice (4 spotlight steps; the spotlight follows the gate once it's close): controls and a canister to jump, the host gate (remote → default gateway), R1's table with a /16 and a /24 (longest match → G0/0/1), then default route / no route / TTL. Not logged.
- Headless: practice played through (only `d:` logged); easy right 11/11 and medium half wrong 7/14, server grade identical. Unit tests 38/38 (new Hop Runner test checks every router answer against a longest-match lookup).
- SQL: Module 10 block added to `module-games-all.sql` (the old Module 10 question game is retired as a draft; skips with a notice if a database has no Module 10). Tested locally twice.

### Module 10: Route Architect replaces Hop Runner (user, 2026-12-19)
- User: Hop Runner's gates were still just picking from choices. Route Architect is a network-map building game: nothing to pick from; the player builds the forwarding and watches it work.
- `lib/skill/route-architect.ts`: seeded levels (easy 4, medium 5, hard 6; packets 8 / 12 / 15): GATEWAY (set both hosts' default gateways, 8.4), STATIC (two routers, a static route each way, 8.5.3–8.5.4), DEFAULT (edge router to the ISP: S* 0.0.0.0/0 on R1 and R2, plus a LAN route on medium/hard, 8.5.3/8.5.6), LONGEST (a locked /16 summary on R1 sends the whole block to R2, which defaults back: the /24 behind R3 loops until TTL 0 until the player adds the specific route, 8.5.1), V6 (gateways and static routes with /64s, hop limit, 8.3/8.5.5), LOOP (hard: preset routes where R1 and R2 point at each other for LAN C; remove/replace one, 8.2.2). `forward()` does the real forwarding: local delivery or the gateway (which must be on the host's network), TTL / hop limit 64 decremented per router (drop at 1), longest match over C + static routes (connected beats static on a tie), default route, drop with no match, packets sent to the ISP for our own networks fail. `table()` / `rowText()` give `show ip route` lines (C, L, S, S*, [1/0] via next hop). Log per level's first send: `L<n>|g,<host>,<port>|r,<router>,<addr>,<len>,<port>|x,<preset>`; the grader rebuilds the level and forwards every packet.
- `games/route-architect/` (`ArchitectScene.ts`, `art.ts`, `index.ts`): blueprint map (grid, light pools, drafting corners), Cisco-style round routers, switches and PCs on LAN pads, the ISP cloud, serial links as red zigzags and Gigabit links in cyan with their networks, ports labelled with interface and address. Drag a host onto a port = gateway (dashed line; amber if it's off the host's network); drag a port onto a LAN / summary block / ISP cloud = static route out that port (connected networks and locked routes are refused with a message; a new route for the same prefix replaces the old one); click a router = its table in the side panel (✕ removes a route). SEND animates every packet (envelope with a TTL / HL tag, speeding up inside loops), then lists each packet ✓ / ✗ with the reason. First send graded; later sends are practice; NEXT LEVEL.
- Practice (4 spotlight steps, its own two-router level): gateway for PC-A, click R1 to read C/L routes, drag R1's serial port onto LAN B, SEND. Not logged.
- Headless: practice played through with real mouse drags (only `d:` logged); easy right 8/8, medium 12/12, hard right 15/15; hard with nothing built 2/15 and half built 8/15, server grade identical. Unit tests 39/39.
- Hop Runner stays registered as a retired draft (`hop-runner` in EXTRA_TYPES). SQL: Module 10 → Route Architect, tested twice locally (Hop Runner retired as a draft).

### Route Architect rebuilt as build-it-yourself (user, 2026-12-19)
- User: "just like packet tracer? why not let them build it themselves" — picked "place + cable + route". Each level now has a job card, an addressing table (ADDRESSING tab, Packet Tracer lab style; PC default gateways are left for the player to work out) and a parts tray with exactly the devices and cables needed. Levels 2+ start from an existing network (LANs already built, or a running R1/R2), so each level is a sensible amount of work.
- Engine (`lib/skill/route-architect.ts`, rewritten): devices (routers with G0/0/0–G0/0/2 and S0/1/0–S0/1/1, switches Fa0/1–8, PCs, the ISP), cables (copper between non-serial ports, serial only S↔S; a port takes one cable; the tray limits the count). The cabling is turned into L2 segments (a switch joins its ports); a cabled router port is up and gets its address from the table, giving its C and L routes; static routes only install while their exit port is up; next hop = the other router / ISP on that segment. Forwarding as before (gateway must answer on the PC's own segment and subnet, TTL / hop limit, longest match with connected winning a tie, default route, drops, loops until TTL 0, our private networks sent to the ISP fail). Log: `L<n>|c,<port>,<port>|g,<pc>,<ip>|r,<router>,<addr>,<len>,<port>|x,<preset>`; the grader rebuilds the level and re-runs the cabling (bad or over-tray cables are ignored).
- Levels: GATEWAY (build all: R1, two switches, three PCs, 5 copper; gateways), STATIC (LANs prebuilt: place R1/R2, 2 copper + 1 serial, a static route each way), DEFAULT (R1 + LANs + ISP prebuilt: ISP serial, R2, default routes, + LAN route on medium/hard), LONGEST (R1/R2/LAN A/LAN X prebuilt with the locked /16 summary: build R3 + LAN Z and add the /24), V6 (like STATIC with IPv6, gateways too), LOOP (hard, all prebuilt: fix the R1↔R2 loop for LAN C).
- Scene: workspace + parts tray strip; router port dots (blue Gigabit, red serial) with names; PCs with NIC dot, IP and a GW tag; switches with a cable handle; drag port → device = cable (switches take the next free port; ✕ on a player cable removes it); drag a placed device to move it, back to the tray to remove it (its cables go too); GW tag → router port = gateway; ROUTER tab: show ip route (✕ removes) + network chips (LANs, links, summary block, Default 0.0.0.0/0) to drag onto a router port. SEND animates packets through switches and links with the TTL / HL tag.
- Practice (6 spotlight steps, its own level): place R1 from the tray, cable G0/0/0 to SW1, the serial link to R2, PC-A's gateway, the LAN B chip onto R1's S0/1/0, SEND. Played headless with real mouse drags; nothing logged but `d:`.
- Headless: easy full build 8/8; hard half built 8/15; server grades identical. Unit tests 39/39. SQL description refreshed (tested twice locally).

### Module 9: Frame Slicer replaces Switch Rush (user, 2026-12-19)
- User: Switch Rush "sucks" (and the bot couldn't reach the top of the room). Picked Frame Slicer from three ideas: a Fruit Ninja-style swipe arcade game.
- `lib/skill/frame-slicer.ts`: hosts PC-A…F (00-60-2F-3A-… MACs) on shuffled ports P1–P6; shifts by difficulty: easy CT + SF (6 frames each, 12), medium CT + FF + SF (18), hard FF + SF + CT (8 each, 24). Each shift has a broadcast (ARP, FF-FF-FF-FF-FF-FF), a multicast on medium/hard (01-00-5E-00-00-FB / 33-33-00-00-00-FB), bad-FCS frames (SF, FF; CT on hard) and runts (FF, SF on medium/hard); the first frame is an unknown unicast. Right handling: runt in FF/SF → DROP; bad FCS in SF → DROP; broadcast/multicast → FLOOD; destination in the real table (every earlier frame's source, learned in arrival order) → its port; else FLOOD. Right slice: CT after DEST, FF at 64 bytes, SF after the FCS (any slice is fine for a runt that's discarded). Log `<k>:<P|D|S|T|64|DA|F|->:<P1-6|FLOOD|DROP|LOST>`; one item per frame (slice and handling both right).
- `games/frame-slicer/` (`SlicerScene.ts`, `art.ts`, `index.ts`): circuit-board arena, six OUT tubes along the top, six port sockets (with their PCs) along the bottom, the FLOOD ring, the BIN, the MAC address table on the left with an inbox of new SRC tags, the shift's method card on the right. Frames launch from their port as ribbons (DEST blue / orange broadcast / purple multicast, SRC green, TYPE, DATA with a dashed 64 B mark, FCS yellow or red when bad, runts torn short), hang near the top and fall back (lost). Swipe through a ribbon to slice (nearest field boundary; the tail drops away); grab the sliced frame and drop it on a target or fling it (it homes on the target it was thrown toward); flood sends copies to every other port. Shift brief between shifts (why that method), combo counter, ✓/✗ only during play.
- Practice (6 spotlight steps, frames hold still): learn PC on P2, cut-through slice, flood the unknown unicast, learn + slice + send the reply out P2, store-and-forward slice + bin a bad-FCS frame. Wrong attempts in practice say what to fix and bring the frame back.
- Testing: the swipe originally grabbed the SRC tag sitting over the DEST/SRC boundary; tags now wait in the inbox. Practice played headless with real mouse swipes, drags and flings (only `d:` logged); a real fling into FLOOD logged `0:D:FLOOD`; medium right 18/18, hard with mistakes 9/24; server grades identical. Unit tests 40/40. SQL: Module 9 → Frame Slicer (Switch Rush retired as a draft, `switch-rush` in EXTRA_TYPES), tested twice locally.
