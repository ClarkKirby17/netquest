/* ══════════════════════════════════════════════════════════════
   CONSOLE QUEST FLOORS: one room per IOS mode, 16×11 tiles

     #  wall              p  pillar             x  live-port floor (shocks, on/off)
     T  the floor's terminal                    o  hole bugs crawl out of
     v  stairs down (the next mode)             ^  stairs up (back a mode)
     E  "end" pad: straight back to Switch#     D  the lobby door devices come in by
     1 2 3  where broken devices wait (lobby)
   ══════════════════════════════════════════════════════════════ */

export const T = 32;
export const COLS = 16;
export const ROWS = 11;
export const ROOM_W = COLS * T;
export const ROOM_H = ROWS * T;

export const FLOORS: string[][] = [
  /* Floor 1: User EXEC (Switch>), the lobby. */
  [
    "################",
    "#......T.......#",
    "#..............#",
    "#.....pp.......#",
    "D..............#",
    "#..1..2..3..o..#",
    "#..............#",
    "#.....pp.....v.#",
    "#..............#",
    "#..o...........#",
    "################",
  ],
  /* Floor 2: Privileged EXEC (Switch#), the vault. */
  [
    "################",
    "#^.....T.......#",
    "#..............#",
    "#..pp......pp..#",
    "#..pp..o...pp..#",
    "#..............#",
    "#..o.......o...#",
    "#......pp......#",
    "#............v.#",
    "#..............#",
    "################",
  ],
  /* Floor 3: Global config (Switch(config)#), the control room. */
  [
    "################",
    "#^.....T.......#",
    "#..............#",
    "#.p..p....p..p.#",
    "#.....o........#",
    "#..p.......p...#",
    "#.......o......#",
    "#.p..p....p..p.#",
    "#E...........v.#",
    "#..............#",
    "################",
  ],
  /* Floor 4: Interface / line config (Switch(config-if)#), the port hall. */
  [
    "################",
    "#^.....T.......#",
    "#..............#",
    "#..xx......xx..#",
    "#..xx..o...xx..#",
    "#..............#",
    "#.o..........o.#",
    "#....xx..xx....#",
    "#E.............#",
    "#.....o........#",
    "################",
  ],
];

export const FLOOR_LOOK = [
  { name: "Lobby", floor: "#14284a", floor2: "#0f1f3a", wall: "#2d8cff", accent: "#00f5a0" },
  { name: "Vault", floor: "#2a2410", floor2: "#211c0b", wall: "#ffc23d", accent: "#00d9ff" },
  { name: "Control room", floor: "#2a160c", floor2: "#211109", wall: "#ff8a3d", accent: "#ffb84d" },
  { name: "Port hall", floor: "#1e1030", floor2: "#170c26", wall: "#a970ff", accent: "#c58bff" },
] as const;

/** Tile positions (centre, in room space) of a character on a floor. */
export function find(floor: number, ch: string): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  FLOORS[floor].forEach((row, r) => [...row].forEach((c, k) => c === ch && out.push({ x: k * T + T / 2, y: r * T + T / 2 })));
  return out;
}
