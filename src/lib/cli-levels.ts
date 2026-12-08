/* Net CLI final assessment levels. One Net CLI game can hold scenarios
   for every level (game_assessments.cli_scenarios: { level, title,
   briefing } per scenario); the student picks a level and a topology.
   Each level has its own time limit and points, and is passed on its own.
   Safe to import from client components. */

export const CLI_LEVELS = {
  easy: { label: "Easy", minutes: 10, points: 50, blurb: "Name the device, set up its key ports, save." },
  medium: { label: "Medium", minutes: 15, points: 75, blurb: "Add VLANs or addressing, uplinks and remote access." },
  hard: { label: "Hard", minutes: 20, points: 100, blurb: "The full build: every port, VLAN and service." },
} as const;

/* The topologies students choose from first (then a level). Each names
   the device they configure. */
export const CLI_TOPOLOGIES = {
  "inter-switch": {
    label: "Inter-Switch Connectivity",
    device: "the first switch (SW1)",
    blurb: "Link switches with trunks and carry VLANs between them.",
  },
  "router-switch": {
    label: "Router-to-Switch Integration",
    device: "the router",
    blurb: "Connect the router to the LAN switch and make it the gateway.",
  },
  star: {
    label: "Star Topology",
    device: "the hub switch",
    blurb: "Every PC plugs into one central switch; build that center.",
  },
} as const;

export type CliTopology = keyof typeof CLI_TOPOLOGIES;
export const CLI_TOPOLOGY_KEYS = Object.keys(CLI_TOPOLOGIES) as CliTopology[];
export const isCliTopology = (v: unknown): v is CliTopology => typeof v === "string" && v in CLI_TOPOLOGIES;

export type CliLevel = keyof typeof CLI_LEVELS;
export const CLI_LEVEL_KEYS = Object.keys(CLI_LEVELS) as CliLevel[];
export const isCliLevel = (v: unknown): v is CliLevel => typeof v === "string" && v in CLI_LEVELS;

export type CliScenarioInfo = { level: CliLevel; title: string; briefing: string; topology: CliTopology | null };

/** The scenario list stored on a game, cleaned (unknown levels dropped to null). */
export function scenarioList(raw: unknown): (CliScenarioInfo | null)[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((s) =>
    s && typeof s === "object" && isCliLevel((s as CliScenarioInfo).level)
      ? {
          level: (s as CliScenarioInfo).level,
          title: String((s as CliScenarioInfo).title ?? ""),
          briefing: String((s as CliScenarioInfo).briefing ?? ""),
          topology: isCliTopology((s as CliScenarioInfo).topology) ? (s as CliScenarioInfo).topology : null,
        }
      : null
  );
}

/* ─────────── per-level settings (time limit, points) ───────────
   game_assessments.cli_levels: { easy: { minutes, points }, … }; anything
   missing falls back to CLI_LEVELS. Admins edit these on the Assessment
   task page. */

export type LevelOverrides = Partial<Record<CliLevel, { minutes?: number; points?: number }>> | null | undefined;

export function levelConfig(raw: unknown, level: CliLevel) {
  const base = CLI_LEVELS[level];
  const o = raw && typeof raw === "object" ? (raw as Record<string, { minutes?: unknown; points?: unknown }>)[level] : undefined;
  const minutes = Number(o?.minutes);
  const points = Number(o?.points);
  return {
    label: base.label,
    blurb: base.blurb,
    minutes: Number.isInteger(minutes) && minutes >= 1 && minutes <= 180 ? minutes : base.minutes,
    points: Number.isInteger(points) && points >= 0 && points <= 1000 ? points : base.points,
  };
}
