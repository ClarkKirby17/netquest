import type { AssessmentGame } from "@/db/schema";
import { GAMES } from "./games";

/* Where each game lives in the admin menu:
     Net CLI games outside modules → Assessment task (the final assessment)
     other games outside modules   → Arcade games
     module games                  → Module games
   Used by the editor, its redirects, and the preview's exit link. */
export function adminHomeFor(a: { kind: "module" | "arcade"; game: AssessmentGame }) {
  if (a.kind === "arcade" && GAMES[a.game]?.terminal) return "/admin/assessment-task";
  return a.kind === "arcade" ? "/admin/arcade" : "/admin/game-assessments";
}

export function adminHomeLabel(a: { kind: "module" | "arcade"; game: AssessmentGame }) {
  if (a.kind === "arcade" && GAMES[a.game]?.terminal) return "Assessment task";
  return a.kind === "arcade" ? "Arcade games" : "Module games";
}
