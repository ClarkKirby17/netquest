/* ══════════════════════════════════════════════════════════════
   NIGHT SHIFT: what's graded (Module 8, Basic Router Configuration)

   A Five Nights at Freddy's-style night in the network room. Through
   the night, incidents open on the office network (an interface down,
   a wrong gateway address, an open console port, remote logins with no
   password, no enable secret, plain-text passwords, no banner, a switch
   that can't be managed from the other floor, a missing IPv6 address,
   the wrong hostname). Each one sends a gremlin creeping towards the
   room. Near dawn the power fails: whatever isn't in startup-config is
   lost.

   The player fixes things by typing real IOS commands into the console
   of R1 (the router) or S1 (the switch). A small IOS simulator below
   runs them, in the browser and again on the server.

   Graded items, one per incident: the device configuration at the
   moment the incident closes, either fixed (the game saw the right
   config) or when its gremlin got in (deadline). The power-cut incident
   checks that R1's running-config was saved to startup-config.

   Log (each entry ≤ 40 characters):
     "d:<difficulty>"
     "c:R:<command>" / "c:S:<command>"   a command typed on R1 / S1
     "<k>:FIX" / "<k>:LATE"               incident k closes here
   The server replays the commands in order and checks each incident's
   config at its marker: what the client claims doesn't count.
   ══════════════════════════════════════════════════════════════ */

export type Difficulty = "easy" | "medium" | "hard";
const DIFFS: Difficulty[] = ["easy", "medium", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === "string" && (DIFFS as string[]).includes(v);

/* ─────────────────────────── the network ─────────────────────────── */

export const R_IFS = ["GigabitEthernet0/0", "GigabitEthernet0/1", "Serial0/0/0"] as const;
export const S_IFS = ["Vlan1"] as const;
export const NET = {
  g0: { ip: "192.168.1.1", mask: "255.255.255.0", floor: "Floor 1" },
  g1: { ip: "192.168.2.1", mask: "255.255.255.0", floor: "Floor 2" },
  s0: { ip: "209.165.200.226", mask: "255.255.255.252" },
  sw: { ip: "192.168.1.2", mask: "255.255.255.0" },
  v6: "2001:DB8:ACAD:2::1/64",
};

export type Iface = { ip: string | null; mask: string | null; up: boolean; desc: string | null; v6: string[] };
export type Config = {
  hostname: string;
  enableSecret: string | null;
  enablePassword: string | null;
  encrypt: boolean;
  banner: string | null;
  con: { password: string | null; login: boolean };
  vty: { password: string | null; login: boolean };
  gateway: string | null;
  ifs: Record<string, Iface>;
};
export type Mode = "user" | "priv" | "conf" | "if" | "line";
export type Dev = { run: Config; start: Config; mode: Mode; curIf: string | null; curLine: "con" | "vty" | null };
export type Net = { R: Dev; S: Dev };
export type Line = { text: string; tone?: "dim" | "err" | "ok" };

/* ─────────────────────────── incidents ─────────────────────────── */

export type Kind = "DOWN" | "WRONGIP" | "CONSOLE" | "VTY" | "ENABLE" | "ENCRYPT" | "BANNER" | "SWGW" | "IPV6" | "HOSTNAME" | "SAVE";
export const POOL: Exclude<Kind, "SAVE">[] = ["DOWN", "WRONGIP", "CONSOLE", "VTY", "ENABLE", "ENCRYPT", "BANNER", "SWGW", "IPV6", "HOSTNAME"];
export type Incident = { k: number; kind: Kind; at: number; ticket: string; detail: string };
export type Night = { incidents: Incident[]; hostname: string; downIf: "GigabitEthernet0/0" | "GigabitEthernet0/1"; powerCut: number };

/** Game clock: 0 = 12 AM … 360 = 6 AM, one game minute per real second. */
export const NIGHT_LEN = 360;
export const LEVELS: Record<Difficulty, { incidents: number; creep: number }> = {
  /* creep: seconds from an incident opening to its gremlin getting in. */
  easy: { incidents: 5, creep: 95 },
  medium: { incidents: 7, creep: 80 },
  hard: { incidents: 9, creep: 66 },
};

export const TICKETS: Record<Kind, (n: Night) => { ticket: string; detail: string }> = {
  DOWN: (n) => {
    const f = n.downIf === "GigabitEthernet0/0" ? NET.g0 : NET.g1;
    return { ticket: `${f.floor} is offline`, detail: `Every PC on ${f.floor} lost the network. Their default gateway is ${f.ip} /24 on R1. Find out why and fix it.` };
  },
  WRONGIP: () => ({ ticket: "Floor 1 can't reach its gateway", detail: `PCs on Floor 1 use ${NET.g0.ip} /24 as their default gateway, but nothing answers there. Fix R1's Floor 1 interface (G0/0).` }),
  CONSOLE: () => ({ ticket: "Someone's at the console port", detail: "Anyone who plugs into R1's console port gets straight in. Make the console line ask for a password." }),
  VTY: () => ({ ticket: "Remote login attempts on R1", detail: "Remote (Telnet/SSH) sessions to R1 aren't protected. Make the VTY lines 0–4 ask for a password." }),
  ENABLE: () => ({ ticket: "Privileged mode is wide open", detail: "Anyone on R1 can type enable and get privileged EXEC with no password. Protect it with an encrypted (secret) password." }),
  ENCRYPT: () => ({ ticket: "Passwords readable in the config", detail: "Line passwords show in plain text in show running-config on R1. Make IOS encrypt them." }),
  BANNER: () => ({ ticket: "Legal: no warning banner", detail: "R1 must show a message-of-the-day banner warning that only authorized access is allowed (keep it short)." }),
  SWGW: () => ({ ticket: "S1 can't be managed from Floor 2", detail: `S1 (management address ${NET.sw.ip} on VLAN 1) answers on Floor 1 but not from Floor 2. Its gateway out is R1, ${NET.g0.ip}.` }),
  IPV6: () => ({ ticket: "Floor 2 needs IPv6", detail: `Floor 2's interface on R1 (G0/1) needs the IPv6 address ${NET.v6}.` }),
  HOSTNAME: (n) => ({ ticket: "Inventory: wrong device name", detail: `R1 still has the factory name. Inventory says it must be named ${n.hostname}.` }),
  SAVE: () => ({ ticket: "Storm warning: power will cut", detail: "The building's power will drop before dawn and R1 will reboot. Anything not saved to startup-config will be lost." }),
};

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
function shuffle<T>(list: T[], r: () => number) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** The night for this run: which incidents, when, in what order. */
export function makeNight(seed: string, difficulty: Difficulty): Night {
  const r = rng(`${seed}|night-shift|${difficulty}`);
  const lv = LEVELS[difficulty];
  let kinds = shuffle([...POOL], r).slice(0, lv.incidents);
  /* DOWN and WRONGIP can't both break G0/0. */
  const downIf = kinds.includes("WRONGIP") || r() < 0.5 ? "GigabitEthernet0/1" : "GigabitEthernet0/0";
  if (downIf === "GigabitEthernet0/1" && kinds.includes("IPV6") && kinds.includes("DOWN")) {
    /* Both touch G0/1: fine, they're separate fixes. */
  }
  const night: Night = { incidents: [], hostname: ["BRANCH-R1", "HQ-EDGE", "OFFICE-GW", "TARLAC-R1"][Math.floor(r() * 4)], downIf, powerCut: 330 };
  /* Spread the openings from 12:20 AM to 4:30 AM. */
  const span = 270 - 20;
  kinds = kinds.slice();
  kinds.forEach((kind, i) => {
    const at = Math.round(20 + (span * i) / Math.max(1, kinds.length - 1) * 0.92 + r() * 10);
    night.incidents.push({ k: i, kind, at, ...TICKETS[kind](night) });
  });
  /* The storm warning at 4:40 AM; power cuts at 5:30 AM. */
  night.incidents.push({ k: kinds.length, kind: "SAVE", at: 280, ...TICKETS.SAVE(night) });
  return night;
}

export const incidentCount = (d: Difficulty) => LEVELS[d].incidents + 1;

/* ─────────────────────────── the devices ─────────────────────────── */

const iface = (ip: string | null, mask: string | null, up: boolean): Iface => ({ ip, mask, up, desc: null, v6: [] });
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

export function startNet(night: Night): Net {
  const has = (k: Kind) => night.incidents.some((i) => i.kind === k);
  const R: Config = {
    hostname: has("HOSTNAME") ? "Router" : "R1",
    enableSecret: has("ENABLE") ? null : "class",
    enablePassword: null,
    encrypt: !has("ENCRYPT"),
    banner: has("BANNER") ? null : "Authorized access only",
    con: has("CONSOLE") ? { password: null, login: false } : { password: "cisco", login: true },
    vty: has("VTY") ? { password: null, login: false } : { password: "cisco", login: true },
    gateway: null,
    ifs: {
      "GigabitEthernet0/0": iface(has("WRONGIP") ? "192.168.10.1" : NET.g0.ip, NET.g0.mask, !(has("DOWN") && night.downIf === "GigabitEthernet0/0")),
      "GigabitEthernet0/1": iface(NET.g1.ip, NET.g1.mask, !(has("DOWN") && night.downIf === "GigabitEthernet0/1")),
      "Serial0/0/0": iface(NET.s0.ip, NET.s0.mask, true),
    },
  };
  /* With ENCRYPT open there must be a plain-text password to see. */
  if (has("ENCRYPT") && has("CONSOLE") && has("VTY")) R.enablePassword = "class";
  const S: Config = {
    hostname: "S1",
    enableSecret: "class",
    enablePassword: null,
    encrypt: true,
    banner: "Authorized access only",
    con: { password: "cisco", login: true },
    vty: { password: "cisco", login: true },
    gateway: has("SWGW") ? null : NET.g0.ip,
    ifs: { Vlan1: iface(NET.sw.ip, NET.sw.mask, true) },
  };
  const dev = (c: Config): Dev => ({ run: c, start: clone(c), mode: "user", curIf: null, curLine: null });
  return { R: dev(R), S: dev(S) };
}

const norm6 = (s: string) => s.toUpperCase().replace(/::0+/g, "::");

/** Is this incident's problem fixed in this network? */
export function isFixed(night: Night, inc: Incident, net: Net): boolean {
  const R = net.R.run;
  switch (inc.kind) {
    case "DOWN": {
      const f = night.downIf === "GigabitEthernet0/0" ? NET.g0 : NET.g1;
      const i = R.ifs[night.downIf];
      return i.up && i.ip === f.ip && i.mask === f.mask;
    }
    case "WRONGIP": {
      const i = R.ifs["GigabitEthernet0/0"];
      return i.up && i.ip === NET.g0.ip && i.mask === NET.g0.mask;
    }
    case "CONSOLE":
      return Boolean(R.con.password) && R.con.login;
    case "VTY":
      return Boolean(R.vty.password) && R.vty.login;
    case "ENABLE":
      return Boolean(R.enableSecret);
    case "ENCRYPT":
      return R.encrypt;
    case "BANNER":
      return Boolean(R.banner && R.banner.trim());
    case "SWGW":
      return net.S.run.gateway === NET.g0.ip;
    case "IPV6":
      return R.ifs["GigabitEthernet0/1"].v6.map(norm6).includes(norm6(NET.v6));
    case "HOSTNAME":
      return R.hostname.toUpperCase() === night.hostname;
    case "SAVE":
      return JSON.stringify(net.R.start) === JSON.stringify(net.R.run);
  }
}

/** The power cut: R1 reboots into its startup-config. */
export function powerCut(net: Net): Net {
  return { ...net, R: { run: clone(net.R.start), start: net.R.start, mode: "user", curIf: null, curLine: null } };
}

/* ─────────────────────────── the IOS console ─────────────────────────── */

const ipOk = (s: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split(".").every((o) => Number(o) <= 255);
const maskOk = (s: string) => ipOk(s) && /^1*0*$/.test(s.split(".").map((o) => Number(o).toString(2).padStart(8, "0")).join(""));

export function prompt(d: Dev) {
  const h = d.run.hostname;
  return { user: `${h}>`, priv: `${h}#`, conf: `${h}(config)#`, if: `${h}(config-if)#`, line: `${h}(config-line)#` }[d.mode];
}

/** Match an abbreviation: unique prefix of one keyword. */
function kw(word: string | undefined, ...cands: string[]) {
  if (!word) return null;
  const w = word.toLowerCase();
  if (cands.includes(w)) return w;
  const hits = cands.filter((c) => c.startsWith(w));
  return hits.length === 1 ? hits[0] : null;
}

function ifName(dev: "R" | "S", words: string[]): string | null {
  const s = words.join("").toLowerCase();
  if (dev === "S") return /^v(l(an?)?)?1$/.test(s) || s === "vlan1" ? "Vlan1" : null;
  let m = /^g(?:i(?:g(?:a(?:b(?:i(?:t(?:e(?:t(?:h(?:e(?:r(?:n(?:e(?:t)?)?)?)?)?)?)?)?)?)?)?)?)?)?(\d\/\d)$/.exec(s);
  if (m && (m[1] === "0/0" || m[1] === "0/1")) return `GigabitEthernet${m[1]}`;
  m = /^s(?:e(?:r(?:i(?:a(?:l)?)?)?)?)?(\d\/\d\/\d)$/.exec(s);
  if (m && m[1] === "0/0/0") return "Serial0/0/0";
  return null;
}
const shortIf = (n: string) => n.replace("GigabitEthernet", "Gi").replace("Serial", "Se");

const HELP: Record<Mode, string[]> = {
  user: ["enable       Turn on privileged commands", "show         Show running system information", "ping         Send echo messages"],
  priv: ["configure    Enter configuration mode", "show         Show running system information", "copy         Copy running-config startup-config", "write        Write running config to memory", "ping         Send echo messages", "disable      Leave privileged mode"],
  conf: ["hostname     Set the system's network name", "enable       Enable secret / password", "service      password-encryption", "banner       motd #text#", "line         console 0 / vty 0 4", "interface    Select an interface", "ip           default-gateway (switch)", "end / exit   Leave configuration mode", "do           Run an EXEC command"],
  if: ["ip address   Set the IPv4 address and mask", "ipv6 address Set an IPv6 address (x::x/64)", "no shutdown  Enable the interface", "shutdown     Disable the interface", "description  Describe the interface", "exit / end   Leave interface configuration"],
  line: ["password     Set the line password", "login        Ask for the password at login", "exit / end   Leave line configuration"],
};

/** Run one command line on one device. Never throws. */
export function exec(net: Net, devKey: "R" | "S", raw: string): { net: Net; out: Line[] } {
  const d: Dev = clone(net[devKey]);
  const out: Line[] = [{ text: `${prompt(d)} ${raw}` }];
  const say = (text: string, tone?: Line["tone"]) => out.push({ text, tone });
  const finish = () => ({ net: { ...net, [devKey]: d } as Net, out });
  const bad = () => {
    say("% Invalid input detected at '^' marker.", "err");
    return finish();
  };
  const incomplete = () => {
    say("% Incomplete command.", "err");
    return finish();
  };
  let words = raw.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return finish();
  if (words[0] === "?" || words[words.length - 1] === "?") {
    HELP[d.mode].forEach((l) => say("  " + l, "dim"));
    return finish();
  }
  const c = d.run;
  /* "do" runs an EXEC command from config modes. */
  let mode: Mode = d.mode;
  if (mode !== "user" && mode !== "priv" && kw(words[0], "do")) {
    words = words.slice(1);
    mode = "priv";
    if (!words.length) return incomplete();
  }
  const w0 = words[0];

  /* ── leaving modes ── */
  if (d.mode !== "user" && d.mode !== "priv" && mode === d.mode) {
    if (kw(w0, "end") === "end" && words.length === 1) {
      d.mode = "priv";
      d.curIf = null;
      d.curLine = null;
      return finish();
    }
    if (kw(w0, "exit") === "exit" && words.length === 1) {
      d.mode = d.mode === "conf" ? "priv" : "conf";
      d.curIf = null;
      d.curLine = null;
      return finish();
    }
  }

  /* ── EXEC (user / priv) ── */
  if (mode === "user" || mode === "priv") {
    const cmd = kw(w0, "enable", "disable", "configure", "show", "copy", "write", "ping", "exit", "logout");
    if (cmd === "enable" && words.length === 1) {
      if (mode === "user") d.mode = "priv";
      return finish();
    }
    if (cmd === "disable" && mode === "priv" && d.mode === "priv") {
      d.mode = "user";
      return finish();
    }
    if ((cmd === "exit" || cmd === "logout") && d.mode !== "conf") {
      d.mode = "user";
      say("", "dim");
      say(`${c.hostname} con0 is now available. Press RETURN to get started.`, "dim");
      return finish();
    }
    if (cmd === "configure" && mode === "priv" && d.mode === "priv") {
      if (words[1] && !kw(words[1], "terminal")) return bad();
      d.mode = "conf";
      say("Enter configuration commands, one per line.  End with CNTL/Z.", "dim");
      return finish();
    }
    if (cmd === "show") return show(d, devKey, words.slice(1), mode, say, finish, bad);
    if (cmd === "ping") {
      const ip = words[1];
      if (!ip) return incomplete();
      if (!ipOk(ip)) return bad();
      say("Type escape sequence to abort.", "dim");
      say(`Sending 5, 100-byte ICMP Echos to ${ip}, timeout is 2 seconds:`, "dim");
      const okPing = reachable(net, devKey, d, ip);
      say(okPing ? "!!!!!" : ".....", okPing ? "ok" : "err");
      say(`Success rate is ${okPing ? "100 percent (5/5)" : "0 percent (0/5)"}`, okPing ? "ok" : "err");
      return finish();
    }
    if ((cmd === "copy" || cmd === "write") && mode === "priv") {
      const okCopy = cmd === "write" ? !words[1] || kw(words[1], "memory") === "memory" : kw(words[1], "running-config") && kw(words[2], "startup-config");
      if (!okCopy) return cmd === "copy" && words.length < 3 ? incomplete() : bad();
      d.start = clone(d.run);
      if (cmd === "copy") say("Destination filename [startup-config]?", "dim");
      say("Building configuration...", "dim");
      say("[OK]", "ok");
      return finish();
    }
    if (mode === "user" && (cmd === "configure" || cmd === "copy" || cmd === "write")) return bad();
    return bad();
  }

  /* ── global config ── */
  if (d.mode === "conf") {
    const cmd = kw(w0, "hostname", "enable", "service", "banner", "line", "interface", "ip", "no");
    if (cmd === "hostname") {
      if (!words[1]) return incomplete();
      if (!/^[A-Za-z][A-Za-z0-9-]{0,30}$/.test(words[1])) return bad();
      c.hostname = words[1];
      return finish();
    }
    if (cmd === "enable") {
      const what = kw(words[1], "secret", "password");
      if (!what) return words[1] ? bad() : incomplete();
      const pw = words.slice(2).filter((x) => !/^[05]$/.test(x)).join(" ");
      if (!pw) return incomplete();
      if (what === "secret") c.enableSecret = pw;
      else c.enablePassword = pw;
      return finish();
    }
    if (cmd === "service") {
      if (kw(words[1], "password-encryption") !== "password-encryption") return words[1] ? bad() : incomplete();
      c.encrypt = true;
      return finish();
    }
    if (cmd === "banner") {
      if (kw(words[1], "motd") !== "motd") return words[1] ? bad() : incomplete();
      const rest = raw.trim().replace(/^\S+\s+\S+\s*/, "");
      const delim = rest[0];
      if (!delim) return incomplete();
      const end = rest.indexOf(delim, 1);
      const text = (end > 0 ? rest.slice(1, end) : rest.slice(1)).trim();
      if (end < 0) say("(banner closed at the end of the line)", "dim");
      c.banner = text || null;
      return finish();
    }
    if (cmd === "line") {
      const which = kw(words[1], "console", "vty");
      if (!which) return words[1] ? bad() : incomplete();
      if (which === "console" && words[2] !== "0") return words[2] ? bad() : incomplete();
      if (which === "vty" && !(words[2] === "0" && (words[3] === "4" || words[3] === "15"))) return words[2] ? bad() : incomplete();
      d.mode = "line";
      d.curLine = which === "console" ? "con" : "vty";
      return finish();
    }
    if (cmd === "interface") {
      if (!words[1]) return incomplete();
      const n = ifName(devKey, words.slice(1));
      if (!n) return bad();
      d.mode = "if";
      d.curIf = n;
      return finish();
    }
    if (cmd === "ip") {
      if (kw(words[1], "default-gateway") === "default-gateway") {
        if (devKey !== "S") {
          say("% A router routes: it doesn't use ip default-gateway.", "dim");
          return finish();
        }
        if (!words[2]) return incomplete();
        if (!ipOk(words[2])) return bad();
        c.gateway = words[2];
        return finish();
      }
      return words[1] ? bad() : incomplete();
    }
    if (cmd === "no") {
      const what = kw(words[1], "service", "banner", "enable", "ip");
      if (what === "service" && kw(words[2], "password-encryption")) c.encrypt = false;
      else if (what === "banner") c.banner = null;
      else if (what === "enable" && kw(words[2], "secret") === "secret") c.enableSecret = null;
      else if (what === "enable" && kw(words[2], "password") === "password") c.enablePassword = null;
      else if (what === "ip" && kw(words[2], "default-gateway") && devKey === "S") c.gateway = null;
      else return bad();
      return finish();
    }
    return bad();
  }

  /* ── line config ── */
  if (d.mode === "line") {
    const L = d.curLine === "con" ? c.con : c.vty;
    const cmd = kw(w0, "password", "login", "no", "interface", "line");
    if (cmd === "password") {
      const pw = words.slice(1).filter((x, i) => !(i === 0 && x === "7")).join(" ");
      if (!pw) return incomplete();
      L.password = pw;
      return finish();
    }
    if (cmd === "login") {
      if (words[1] && kw(words[1], "local") === "local") {
        say("% No local usernames are set up on this router: use password + login.", "dim");
        return finish();
      }
      L.login = true;
      return finish();
    }
    if (cmd === "no") {
      const what = kw(words[1], "login", "password");
      if (what === "login") L.login = false;
      else if (what === "password") L.password = null;
      else return bad();
      return finish();
    }
    if (cmd === "interface" || cmd === "line") return execInto(net, devKey, d, raw);
    return bad();
  }

  /* ── interface config ── */
  if (d.mode === "if" && d.curIf) {
    const I = c.ifs[d.curIf];
    const cmd = kw(w0, "ip", "ipv6", "no", "shutdown", "description", "interface", "line");
    if (cmd === "ip") {
      if (kw(words[1], "address") !== "address") return words[1] ? bad() : incomplete();
      if (!words[2] || !words[3]) return incomplete();
      if (!ipOk(words[2]) || !maskOk(words[3])) return bad();
      I.ip = words[2];
      I.mask = words[3];
      return finish();
    }
    if (cmd === "ipv6") {
      if (devKey === "S") return bad();
      if (kw(words[1], "address") !== "address") return words[1] ? bad() : incomplete();
      if (!words[2]) return incomplete();
      if (!/^[0-9A-Fa-f:]+\/\d{1,3}$/.test(words[2]) || !words[2].includes(":")) return bad();
      if (!I.v6.map(norm6).includes(norm6(words[2]))) I.v6.push(words[2].toUpperCase());
      return finish();
    }
    if (cmd === "shutdown" && words.length === 1) {
      I.up = false;
      say(`%LINK-5-CHANGED: Interface ${d.curIf}, changed state to administratively down`, "dim");
      return finish();
    }
    if (cmd === "no") {
      const what = kw(words[1], "shutdown", "ip", "description", "ipv6");
      if (what === "shutdown") {
        if (!I.up) {
          I.up = true;
          say(`%LINK-5-CHANGED: Interface ${d.curIf}, changed state to up`, "dim");
          say(`%LINEPROTO-5-UPDOWN: Line protocol on Interface ${d.curIf}, changed state to up`, "dim");
        }
        return finish();
      }
      if (what === "ip" && kw(words[2], "address")) {
        I.ip = null;
        I.mask = null;
        return finish();
      }
      if (what === "ipv6" && kw(words[2], "address")) {
        I.v6 = [];
        return finish();
      }
      if (what === "description") {
        I.desc = null;
        return finish();
      }
      return bad();
    }
    if (cmd === "description") {
      I.desc = words.slice(1).join(" ") || null;
      return finish();
    }
    if (cmd === "interface" || cmd === "line") return execInto(net, devKey, d, raw);
    return bad();
  }
  return bad();
}

/** Switching straight from one sub-mode to another (interface → line etc.), like IOS does. */
function execInto(net: Net, devKey: "R" | "S", d: Dev, raw: string) {
  const d2 = { ...d, mode: "conf" as Mode, curIf: null, curLine: null };
  const r = exec({ ...net, [devKey]: d2 } as Net, devKey, raw);
  r.out[0] = { text: `${prompt(d)} ${raw}` };
  return r;
}

function inSubnet(ip: string, net: string, mask: string) {
  const n = (s: string) => s.split(".").reduce((a, o) => a * 256 + Number(o), 0);
  const m = n(mask);
  return (n(ip) & m) >>> 0 === ((n(net) & m) >>> 0);
}

function reachable(net: Net, devKey: "R" | "S", d: Dev, ip: string) {
  const R = devKey === "R" ? d.run : net.R.run;
  const routerUp = Object.values(R.ifs).filter((i) => i.up && i.ip && i.mask);
  if (devKey === "R") return routerUp.some((i) => inSubnet(ip, i.ip!, i.mask!) && ip !== i.ip) || routerUp.some((i) => i.ip === ip);
  const S = d.run;
  const svi = S.ifs.Vlan1;
  if (!svi.up || !svi.ip || !svi.mask) return false;
  if (inSubnet(ip, svi.ip, svi.mask)) {
    const g0 = R.ifs["GigabitEthernet0/0"];
    return ip !== NET.g0.ip || (g0.up && g0.ip === NET.g0.ip);
  }
  if (S.gateway !== NET.g0.ip) return false;
  const g0 = R.ifs["GigabitEthernet0/0"];
  if (!(g0.up && g0.ip === NET.g0.ip)) return false;
  return routerUp.some((i) => inSubnet(ip, i.ip!, i.mask!));
}

const enc = (pw: string) => {
  let h = 7;
  for (const ch of pw) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `7 ${(h.toString(16).toUpperCase() + "0822455D0A16").slice(0, 14)}`;
};
const md5ish = (pw: string) => {
  let h = 5381;
  for (const ch of pw) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  return `5 $1$mERr$${h.toString(36)}hqhLnvxb`;
};

export function configText(c: Config, devKey: "R" | "S"): string[] {
  const L: string[] = ["Building configuration...", "", "Current configuration : 1024 bytes", "!", `hostname ${c.hostname}`, "!"];
  if (c.encrypt) L.splice(4, 0, "service password-encryption", "!");
  if (c.enableSecret) L.push(`enable secret ${md5ish(c.enableSecret)}`);
  if (c.enablePassword) L.push(`enable password ${c.encrypt ? enc(c.enablePassword) : c.enablePassword}`);
  L.push("!");
  for (const [n, i] of Object.entries(c.ifs)) {
    L.push(`interface ${n}`);
    if (i.desc) L.push(` description ${i.desc}`);
    L.push(i.ip ? ` ip address ${i.ip} ${i.mask}` : " no ip address");
    for (const a of i.v6) L.push(` ipv6 address ${a}`);
    if (!i.up) L.push(" shutdown");
    L.push("!");
  }
  if (devKey === "S" && c.gateway) L.push(`ip default-gateway ${c.gateway}`, "!");
  if (c.banner) L.push(`banner motd ^C${c.banner}^C`, "!");
  const line = (name: string, l: Config["con"]) => {
    L.push(name);
    if (l.password) L.push(` password ${c.encrypt ? enc(l.password) : l.password}`);
    if (l.login) L.push(" login");
  };
  line("line con 0", c.con);
  line(devKey === "R" ? "line vty 0 4" : "line vty 0 15", c.vty);
  L.push("!", "end");
  return L;
}

function show(d: Dev, devKey: "R" | "S", args: string[], mode: Mode, say: (t: string, tone?: Line["tone"]) => void, finish: () => { net: Net; out: Line[] }, bad: () => { net: Net; out: Line[] }) {
  const what = kw(args[0], "running-config", "startup-config", "ip", "ipv6", "interfaces", "version");
  const c = d.run;
  if ((what === "running-config" || what === "startup-config") && mode === "user") return bad();
  if (what === "running-config") {
    configText(c, devKey).forEach((l) => say(l, "dim"));
    return finish();
  }
  if (what === "startup-config") {
    configText(d.start, devKey).slice(1).forEach((l) => say(l, "dim"));
    return finish();
  }
  if (what === "ip" && kw(args[1], "interface", "route") === "interface" && kw(args[2], "brief") === "brief") {
    say("Interface              IP-Address      OK? Method Status                Protocol", "dim");
    for (const [n, i] of Object.entries(c.ifs)) {
      const status = i.up ? "up" : "administratively down";
      say(`${n.padEnd(23)}${(i.ip ?? "unassigned").padEnd(16)}YES manual ${status.padEnd(22)}${i.up ? "up" : "down"}`, i.up ? "dim" : "err");
    }
    return finish();
  }
  if (what === "ip" && kw(args[1], "interface", "route") === "route") {
    if (devKey === "S") {
      say(`Default gateway is ${c.gateway ?? "not set"}`, "dim");
      return finish();
    }
    say("Codes: L - local, C - connected, S - static", "dim");
    say("Gateway of last resort is not set", "dim");
    for (const [n, i] of Object.entries(c.ifs)) {
      if (!i.up || !i.ip || !i.mask) continue;
      const bits = i.mask.split(".").map((o) => Number(o).toString(2).padStart(8, "0")).join("").replace(/0/g, "").length;
      const parts = i.ip.split(".").map(Number);
      const m = i.mask.split(".").map(Number);
      const netw = parts.map((p, k) => p & m[k]).join(".");
      say(`C    ${netw}/${bits} is directly connected, ${shortIf(n)}`, "dim");
      say(`L    ${i.ip}/32 is directly connected, ${shortIf(n)}`, "dim");
    }
    return finish();
  }
  if (what === "ipv6" && kw(args[1], "interface") && kw(args[2], "brief") === "brief" && devKey === "R") {
    for (const [n, i] of Object.entries(c.ifs)) {
      say(`${n.padEnd(23)}[${i.up ? "up/up" : "administratively down/down"}]`, i.up ? "dim" : "err");
      if (i.v6.length) i.v6.forEach((a) => say(`    ${a.replace(/\/\d+$/, "")}`, "dim"));
      else say("    unassigned", "dim");
    }
    return finish();
  }
  if (what === "interfaces") {
    for (const [n, i] of Object.entries(c.ifs)) {
      say(`${n} is ${i.up ? "up" : "administratively down"}, line protocol is ${i.up ? "up" : "down"}`, i.up ? "dim" : "err");
      if (i.desc) say(`  Description: ${i.desc}`, "dim");
      say(`  Internet address is ${i.ip ? `${i.ip}/${i.mask?.split(".").map((o) => Number(o).toString(2)).join("").replace(/0/g, "").length}` : "not set"}`, "dim");
    }
    return finish();
  }
  if (what === "version") {
    say(`Cisco IOS Software, ${devKey === "R" ? "ISR4321" : "C2960"} Software, Version 15.x`, "dim");
    say(`${c.hostname} uptime is 4 hours, 12 minutes`, "dim");
    return finish();
  }
  return args[0] ? bad() : (say("% Incomplete command.", "err"), finish());
}

/* ─────────────────────────── replay + grading ─────────────────────────── */

export const MAX_CMD = 34;

export function readLog(log: string[]) {
  const head = log.find((l) => l.startsWith("d:"));
  const difficulty = head && isDifficulty(head.slice(2)) ? (head.slice(2) as Difficulty) : null;
  return { difficulty };
}

/**
 * Replay a log: run every command, and at each incident's first marker
 * check that incident on the network as it is then. The power-cut
 * incident's marker also reboots R1 into its startup-config.
 */
export function replay(seed: string, log: string[], difficulty: Difficulty) {
  const night = makeNight(seed, difficulty);
  let net = startNet(night);
  const results = new Map<number, boolean>();
  for (const e of log.slice(0, 800)) {
    const c = /^c:([RS]):(.{1,40})$/.exec(e);
    if (c) {
      net = exec(net, c[1] as "R" | "S", c[2].slice(0, MAX_CMD)).net;
      continue;
    }
    const m = /^(\d{1,2}):(FIX|LATE)$/.exec(e);
    if (m) {
      const k = Number(m[1]);
      const inc = night.incidents[k];
      if (!inc || results.has(k)) continue;
      results.set(k, isFixed(night, inc, net));
      if (inc.kind === "SAVE") net = powerCut(net);
    }
  }
  return { night, net, results };
}

/** Why the right fix is right (for the review). */
export function lesson(night: Night, inc: Incident): { fix: string; why: string } {
  switch (inc.kind) {
    case "DOWN":
      return { fix: `int ${shortIf(night.downIf).toLowerCase()} → no shutdown`, why: "Router interfaces start administratively down (shutdown). The address was right; the interface just had to be enabled with no shutdown. show ip interface brief shows it." };
    case "WRONGIP":
      return { fix: `int g0/0 → ip address ${NET.g0.ip} ${NET.g0.mask}`, why: "Hosts send off-network traffic to their default gateway, so the router's LAN interface must have exactly the address the hosts use as their gateway, with the same mask." };
    case "CONSOLE":
      return { fix: "line console 0 → password … → login", why: "password sets the console password, and login makes the line actually ask for it. Without login the password is never checked." };
    case "VTY":
      return { fix: "line vty 0 4 → password … → login", why: "The VTY lines are the remote (Telnet/SSH) logins. They need a password and login, or remote access isn't protected." };
    case "ENABLE":
      return { fix: "enable secret …", why: "enable secret protects privileged EXEC mode with an encrypted (hashed) password; enable password is the old, weaker plain-text form." };
    case "ENCRYPT":
      return { fix: "service password-encryption", why: "service password-encryption encrypts the plain-text passwords (console, VTY, enable password) so they can't be read in show running-config." };
    case "BANNER":
      return { fix: "banner motd #Authorized access only#", why: "banner motd sets the message of the day shown at login: a legal warning that only authorized people may access the device. The # is the delimiter." };
    case "SWGW":
      return { fix: `on S1: ip default-gateway ${NET.g0.ip}`, why: "A Layer 2 switch only answers devices in its own subnet unless it knows its default gateway (the router's interface on its LAN). It's set in global config." };
    case "IPV6":
      return { fix: `int g0/1 → ipv6 address ${NET.v6}`, why: "IPv6 addresses are set on the interface with ipv6 address, with the prefix length after a slash." };
    case "HOSTNAME":
      return { fix: `hostname ${night.hostname}`, why: "hostname (in global config) names the device; the prompt changes straight away. Every device should have a unique, meaningful name." };
    case "SAVE":
      return { fix: "copy running-config startup-config", why: "Changes go into running-config in RAM, which is lost when the power goes. Copying it to startup-config in NVRAM keeps it through a reboot." };
  }
}

export function gradeNightShift(seed: string, log: string[], passingScore: number, fallback: Difficulty = "easy") {
  const { difficulty } = readLog(log);
  const d = difficulty ?? fallback;
  const { results } = replay(seed, log, d);
  const total = incidentCount(d);
  let correct = 0;
  for (const v of results.values()) if (v) correct++;
  const answered = results.size;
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
