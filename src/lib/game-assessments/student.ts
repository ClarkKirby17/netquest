import type { ModuleGameCard } from "@/components/game-assessments/GameAssessmentCard";
import { GAMES } from "./games";
import { moduleGameFor } from "./engine";

/** The module's game card, as plain serializable data. */
export async function moduleGameCard(userId: number, moduleId: number): Promise<ModuleGameCard | null> {
  const g = await moduleGameFor(userId, moduleId);
  if (!g) return null;
  return {
    assessmentId: g.assessmentId,
    game: g.game,
    gameName: GAMES[g.game].name,
    title: g.title,
    description: g.description,
    instructions: g.instructions,
    passingScore: g.passingScore,
    maxAttempts: g.maxAttempts,
    attemptsUsed: g.attemptsUsed,
    attemptsLeft: g.attemptsLeft,
    bestPercent: g.bestPercent,
    questionCount: g.questionCount,
    timeLimitSeconds: g.timeLimitSeconds,
    status: g.status,
    retryAt: g.retryAt ? g.retryAt.toISOString() : null,
    href: g.href,
    unlocked: g.unlocked,
  };
}
