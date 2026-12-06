import { and, eq } from "drizzle-orm";
import { db, gameAssessments, gameCliObjectives, gameQuestions, gameQuestionChoices } from "@/db";
import { STARTER_OBJECTIVES } from "./cli";
import { ASSESSMENT_GAMES, GAMES, defaultSettings } from "./games";
import { choiceRows } from "./admin";

/* ══════════════════════════════════════════════════════════════
   BUILT-IN ARCADE GAMES

   Every game type has one arcade game that exists from the start,
   published, with a few starter questions, so students can play
   before anyone writes a question. When an admin adds a question of
   their own, that game's starter questions are archived (see
   saveQuestion). Built-in games can be renamed, re-set and
   unpublished, but not deleted.
   ══════════════════════════════════════════════════════════════ */

type Starter = { prompt: string; options: string[]; correct: number; explanation: string };

const BANK: Starter[] = [
  { prompt: "Which device forwards packets between different networks?", options: ["Router", "Switch", "Hub", "Repeater"], correct: 0, explanation: "Routers connect networks and choose the path a packet takes between them." },
  { prompt: "At which OSI layer does a switch mainly work?", options: ["Layer 2: Data link", "Layer 1: Physical", "Layer 3: Network", "Layer 4: Transport"], correct: 0, explanation: "Switches forward frames using MAC addresses, which belong to the data link layer." },
  { prompt: "Which address identifies a network card on the local network?", options: ["MAC address", "IP address", "Port number", "Domain name"], correct: 0, explanation: "A MAC address is burned into the network interface and is used for delivery on the local link." },
  { prompt: "How many bits are in an IPv4 address?", options: ["32", "64", "128", "16"], correct: 0, explanation: "IPv4 addresses are 32 bits, written as four 8-bit numbers." },
  { prompt: "Which protocol gives devices an IP address automatically?", options: ["DHCP", "DNS", "FTP", "ARP"], correct: 0, explanation: "DHCP hands out IP addresses, masks, gateways and DNS servers." },
  { prompt: "Which protocol turns www.example.com into an IP address?", options: ["DNS", "DHCP", "HTTP", "ICMP"], correct: 0, explanation: "DNS resolves names to addresses." },
  { prompt: "Which command checks whether a host can be reached?", options: ["ping", "show vlan", "copy run start", "enable"], correct: 0, explanation: "ping sends ICMP echo requests and waits for replies." },
  { prompt: "What kind of network usually covers a single building?", options: ["LAN", "WAN", "MAN", "The Internet"], correct: 0, explanation: "A local area network (LAN) covers a small area such as a home, office or building." },
];
const PER_GAME = 5;

/** Five starter questions per game, rotated so games don't all ask the same five. */
function startersFor(index: number) {
  return Array.from({ length: PER_GAME }, (_, i) => BANK[(index * 3 + i) % BANK.length]);
}

/**
 * Create any missing built-in arcade game. Cheap when they all exist
 * (one query), so pages call it on every load.
 */
export async function ensureBuiltinArcadeGames() {
  const have = await db
    .select({ game: gameAssessments.game })
    .from(gameAssessments)
    .where(and(eq(gameAssessments.kind, "arcade"), eq(gameAssessments.isBuiltin, true)));
  const existing = new Set(have.map((h) => h.game));

  for (const [index, game] of ASSESSMENT_GAMES.entries()) {
    if (existing.has(game) || !GAMES[game].playable) continue;
    try {
      await db.transaction(async (tx) => {
        const now = new Date();
        const [a] = await tx
          .insert(gameAssessments)
          .values({
            kind: "arcade",
            isBuiltin: true,
            moduleId: null,
            game,
            title: GAMES[game].name,
            description: GAMES[game].tagline,
            instructions: GAMES[game].terminal
              ? "Bring up a new router: name it, address its first port, switch the port on and save."
              : "",
            timeLimitSeconds: GAMES[game].terminal ? 600 : null,
            status: "published",
            publishedAt: now,
            maxAttempts: 0,
            cooldownMinutes: 0,
            pointsPerRun: 50,
            settings: defaultSettings(game),
          })
          .returning({ id: gameAssessments.id });

        if (GAMES[game].terminal) {
          /* Net CLI: starter objectives instead of questions. */
          await tx.insert(gameCliObjectives).values(
            STARTER_OBJECTIVES.map((o, i) => ({
              assessmentId: a.id,
              kind: o.kind,
              iface: o.iface ?? null,
              value: o.value ?? null,
              value2: o.value2 ?? null,
              sortOrder: i + 1,
              isStarter: true,
            }))
          );
          return;
        }

        for (const [i, q] of startersFor(index).entries()) {
          const [row] = await tx
            .insert(gameQuestions)
            .values({
              assessmentId: a.id,
              type: "multiple_choice",
              prompt: q.prompt,
              explanation: q.explanation,
              points: 1,
              sortOrder: i + 1,
              isStarter: true,
            })
            .returning({ id: gameQuestions.id });
          await tx.insert(gameQuestionChoices).values(
            choiceRows(row.id, { kind: "single", options: q.options, correctIndex: q.correct })
          );
        }
      });
    } catch (e) {
      /* Two first visits at once: the unique index lets only one win. */
      const err = e as { code?: string; cause?: { code?: string } };
      if (err?.code !== "23505" && err?.cause?.code !== "23505") console.error("[arcade] built-in game", game, e);
    }
  }
}
