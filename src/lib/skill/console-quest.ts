/* ══════════════════════════════════════════════════════════════
   CONSOLE QUEST: what's graded (Module 2, Basic Switch and End
   Device Configuration)

   A top-down dungeon game where the dungeon is the switch. Its four
   floors are the Cisco IOS command modes (2.2), stacked in their real
   order, and the stairs between them are the commands that move you:
     floor 1  User EXEC          Switch>
     floor 2  Privileged EXEC    Switch#            (enable / disable)
     floor 3  Global config      Switch(config)#    (configure terminal / exit)
     floor 4  Interface / line   Switch(config-if)# (interface vlan 1 / exit)
   plus an "end" pad on floors 3 and 4 that goes straight back to #.

   Broken devices queue up in the lobby, each with a job (2.3–2.9), e.g.
   "save the configuration". The player carries the job down to a floor
   and runs it at that floor's terminal. The FIRST floor a job is tried
   on is its grade (it can still be finished on the right floor after).

   Log: "d:<difficulty>", then "<k>:<U|P|G|I>" per job in queue order.
   The run's jobs are rebuilt here from the session id. Pure: the game
   and the server share it.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

export type Mode = "U" | "P" | "G" | "I";
export const MODES: Mode[] = ["U", "P", "G", "I"];
export const MODE_INFO: Record<Mode, { name: string; prompt: string; down: string; up: string; color: number; css: string }> = {
  U: { name: "User EXEC", prompt: "Switch>", down: "enable", up: "", color: 0x00f5a0, css: "#00f5a0" },
  P: { name: "Privileged EXEC", prompt: "Switch#", down: "configure terminal", up: "disable", color: 0x00d9ff, css: "#00d9ff" },
  G: { name: "Global config", prompt: "Switch(config)#", down: "interface vlan 1", up: "exit", color: 0xffb84d, css: "#ffb84d" },
  I: { name: "Interface / line config", prompt: "Switch(config-if)#", down: "", up: "exit", color: 0xc58bff, css: "#c58bff" },
};

export type JobKind =
  | "ping" | "trace" | "locked"
  | "unsaved" | "showrun" | "reload"
  | "noname" | "nosecret" | "nobanner" | "plaintext"
  | "portdown" | "noip" | "console" | "vty";

export const JOBS: Record<JobKind, { name: string; problem: string; command: string; mode: Mode }> = {
  ping: { name: "Unreachable host", problem: "is the other device reachable? Test the link", command: "ping 192.168.1.10", mode: "U" },
  trace: { name: "Lost path", problem: "a packet is lost somewhere on the way: find the hops", command: "traceroute 192.168.1.10", mode: "U" },
  locked: { name: "Locked crown", problem: "you need more privileges to manage this switch", command: "enable", mode: "U" },
  unsaved: { name: "Unsaved config", problem: "changes live only in RAM and vanish on a reboot", command: "copy running-config startup-config", mode: "P" },
  showrun: { name: "Mystery config", problem: "nobody knows what this switch is running", command: "show running-config", mode: "P" },
  reload: { name: "Frozen switch", problem: "it needs a restart to load the saved config", command: "reload", mode: "P" },
  noname: { name: "Nameless switch", problem: "still called \"Switch\": nobody can tell it apart", command: "hostname S1", mode: "G" },
  nosecret: { name: "Open privilege", problem: "anyone can reach privileged EXEC with no password", command: "enable secret class", mode: "G" },
  nobanner: { name: "Silent login", problem: "no warning to people who log in without permission", command: "banner motd #Authorized access only#", mode: "G" },
  plaintext: { name: "Plain-text passwords", problem: "passwords show up in plain text in the config", command: "service password-encryption", mode: "G" },
  portdown: { name: "Dark port", problem: "the interface is administratively down", command: "no shutdown", mode: "I" },
  noip: { name: "No address", problem: "the switch has no IP address to be managed on", command: "ip address 192.168.1.2 255.255.255.0", mode: "I" },
  console: { name: "Open console", problem: "anyone with a console cable gets straight in", command: "password cisco + login (line console 0)", mode: "I" },
  vty: { name: "Open remote line", problem: "remote (Telnet/SSH) logins need no password", command: "password cisco + login (line vty 0 15)", mode: "I" },
};
const BY_MODE: Record<Mode, JobKind[]> = {
  U: ["ping", "trace", "locked"],
  P: ["unsaved", "showrun", "reload"],
  G: ["noname", "nosecret", "nobanner", "plaintext"],
  I: ["portdown", "noip", "console", "vty"],
};

/* Every mode is needed equally often, so one floor alone scores 25%. */
export const LEVELS: Record<Difficulty, { jobs: number }> = {
  easy: { jobs: 8 },
  medium: { jobs: 12 },
  hard: { jobs: 16 },
};

/* ─────────────────────────── random, from the seed ─────────────────────────── */

function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Fisher–Yates, never sort(): browsers sort differently, the run must not. */
function shuffle<T>(list: T[], r: () => number) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** This run's jobs, in the order the devices arrive. */
export function makeJobs(seed: string, difficulty: Difficulty): JobKind[] {
  const r = rng(`${seed}|console-quest|${difficulty}`);
  const each = LEVELS[difficulty].jobs / 4;
  const modes: Mode[] = [];
  for (const m of MODES) for (let i = 0; i < each; i++) modes.push(m);
  shuffle(modes, r);
  return modes.map((m) => BY_MODE[m][Math.floor(r() * BY_MODE[m].length)]);
}

/** One line for after a job: the command and where it's typed. */
export function lesson(kind: JobKind) {
  const j = JOBS[kind];
  return `${j.name}: ${j.command}, typed at ${MODE_INFO[j.mode].prompt}`;
}

/* ─────────────────────────── grading ─────────────────────────── */

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  const calls = new Map<number, Mode>();
  for (const l of log) {
    const m = /^(\d{1,3}):(U|P|G|I)$/.exec(l);
    if (m && !calls.has(Number(m[1]))) calls.set(Number(m[1]), m[2] as Mode);
  }
  return { difficulty, calls };
}

export function gradeConsoleQuest(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty, calls } = readLog(log);
  const jobs = makeJobs(seed, difficulty ?? fallback);
  let correct = 0;
  let answered = 0;
  jobs.forEach((k, i) => {
    const c = calls.get(i);
    if (!c) return;
    answered++;
    if (c === JOBS[k].mode) correct++;
  });
  const total = jobs.length;
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
  return {
    score: correct,
    maxScore: total,
    percent,
    passed: percent >= passingScore,
    correct,
    incorrect: answered - correct,
    unanswered: total - answered,
    total,
  };
}
