/* Net CLI final assessment levels. One Net CLI game can hold scenarios
   for every level (game_assessments.cli_scenarios: { level, title,
   briefing } per scenario); the student picks a level and a topology.
   Each level has its own time limit and points, and is passed on its own.
   Safe to import from client components. */

export const CLI_LEVELS = {
  easy: { label: "Easy", minutes: 10, points: 50, blurb: "Bring one router online: name, address, describe, save." },
  medium: { label: "Medium", minutes: 15, points: 75, blurb: "A site router: LAN, ISP link, remote access, DHCP, default route." },
  hard: { label: "Hard", minutes: 20, points: 100, blurb: "VLANs, router-on-a-stick, NAT and the ISP edge." },
} as const;

export type CliLevel = keyof typeof CLI_LEVELS;
export const CLI_LEVEL_KEYS = Object.keys(CLI_LEVELS) as CliLevel[];
export const isCliLevel = (v: unknown): v is CliLevel => typeof v === "string" && v in CLI_LEVELS;

export type CliScenarioInfo = { level: CliLevel; title: string; briefing: string };

/** The scenario list stored on a game, cleaned (unknown levels dropped to null). */
export function scenarioList(raw: unknown): (CliScenarioInfo | null)[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((s) =>
    s && typeof s === "object" && isCliLevel((s as CliScenarioInfo).level)
      ? {
          level: (s as CliScenarioInfo).level,
          title: String((s as CliScenarioInfo).title ?? ""),
          briefing: String((s as CliScenarioInfo).briefing ?? ""),
        }
      : null
  );
}
