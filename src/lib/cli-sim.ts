import {
  INTERFACES, blankIface, isObjectiveMet, resolveInterface, shortIf,
  type DeviceState, type IfaceState, type PlayableObjective,
} from "./cli-types";

/* ══════════════════════════════════════════════════════════════
   NET CLI SIMULATOR

   The simulated device console as a pure function:
     (state, command) → (new state, output lines, sound)
   The browser runs it to show the terminal; the server replays the
   same command log through it to grade a session. Objectives are
   graded on the resulting device config, never on the exact
   commands, so any valid path to the right config counts.

   No React, no database: safe on both sides.
   ══════════════════════════════════════════════════════════════ */

export type CliMode = "user" | "priv" | "conf" | "conf-if" | "conf-line" | "conf-dhcp" | "conf-vlan";
export type CliLine = { text: string; tone?: "dim" | "err" };
export type CliFx = "click" | "good" | "bad" | null;
export type SimState = {
  device: DeviceState;
  mode: CliMode;
  curIf: string | null;
  curPool: string | null;
};
export type StepResult = { state: SimState; out: CliLine[]; fx: CliFx };

/* Limits on what the server will replay. */
export const MAX_COMMANDS = 600;
export const MAX_COMMAND_LENGTH = 200;

export function freshDevice(): DeviceState {
  return {
    hostname: "Router",
    reachedPriv: false,
    reachedConf: false,
    saved: false,
    banner: null,
    vtyPassword: null,
    vtyLogin: false,
    ipRouting: false,
    natOverload: false,
    dhcpPools: {},
    routes: [],
    vlans: [],
    verified: false,
    interfaces: Object.fromEntries(INTERFACES.map((n) => [n, blankIface()])),
  };
}

export const freshSim = (): SimState => ({ device: freshDevice(), mode: "user", curIf: null, curPool: null });

const ipOk = (s: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split(".").every((o) => Number(o) <= 255);

export function promptFor(st: SimState) {
  const h = st.device.hostname;
  return {
    user: `${h}>`,
    priv: `${h}#`,
    conf: `${h}(config)#`,
    "conf-if": `${h}(config-if)#`,
    "conf-line": `${h}(config-line)#`,
    "conf-dhcp": `${h}(dhcp-config)#`,
    "conf-vlan": `${h}(config-vlan)#`,
  }[st.mode];
}

function abbrev(word: string, candidates: string[]) {
  const w = word.toLowerCase();
  if (!w) return null;
  const hits = candidates.filter((c) => c.startsWith(w));
  return hits.length === 1 ? hits[0] : candidates.includes(w) ? w : null;
}

const HELP: Record<CliMode, string[]> = {
  user: ["enable        Turn on privileged commands", "show          Show running system information", "exit          Exit the EXEC"],
  priv: ["configure     Enter configuration mode", "show          Show running system information", "ping          Send echo messages", "write         Write running config to memory", "disable       Turn off privileged commands"],
  conf: ["hostname      Set the system's name", "interface     Select an interface (or sub-interface)", "ip            Routing, DHCP and NAT", "vlan          Create a VLAN", "access-list   Define an access list", "line          Configure a terminal line", "banner        Define a login banner", "end           Exit configure mode"],
  "conf-if": ["ip address    Set the interface address", "no shutdown   Enable the interface", "shutdown      Disable the interface", "description   Describe the interface", "speed         Set the port speed", "switchport    Access / trunk settings", "encapsulation Set dot1q on a sub-interface", "exit          Leave interface config"],
  "conf-line": ["password      Set a password", "login         Require password checking", "exit          Leave line config"],
  "conf-dhcp": ["network       Set the pool network", "default-router Set the gateway", "dns-server    Set the DNS server", "exit          Leave DHCP config"],
  "conf-vlan": ["name          Name the VLAN", "exit          Leave VLAN config"],
};

/** Run one command line. Never throws; bad input produces an error line. */
export function step(prev: SimState, raw: string): StepResult {
  const line = String(raw ?? "").slice(0, MAX_COMMAND_LENGTH);
  let st: SimState = prev;
  const out: CliLine[] = [{ text: `${promptFor(prev)} ${line}` }];
  let fx: CliFx = null;

  const say = (text: string, tone?: CliLine["tone"]) => out.push({ text, tone });
  const setDev = (patch: Partial<DeviceState> | ((d: DeviceState) => DeviceState)) => {
    const device = typeof patch === "function" ? patch(st.device) : { ...st.device, ...patch };
    st = { ...st, device };
  };
  const setMode = (mode: CliMode, extra: Partial<SimState> = {}) => {
    st = { ...st, mode, ...extra };
  };
  const done = (): StepResult => ({ state: st, out, fx });
  const invalid = (at = 0): StepResult => {
    say(" ".repeat(promptFor(prev).length + 1 + at) + "^", "err");
    say("% Invalid input detected at '^' marker.", "err");
    fx = "bad";
    return done();
  };
  const ok = (sound: CliFx = "click") => {
    fx = sound;
    return done();
  };

  const cmd = line.trim();
  if (!cmd) return done();
  if (cmd === "?") {
    HELP[st.mode].forEach((l) => say("  " + l, "dim"));
    return done();
  }

  const parts = cmd.split(/\s+/);
  const w0 = parts[0];
  const at = w0.length + 1;
  const d = st.device;

  /* ── user EXEC ── */
  if (st.mode === "user") {
    const c = abbrev(w0, ["enable", "exit", "show"]);
    if (c === "enable") {
      setMode("priv");
      setDev({ reachedPriv: true });
      return ok();
    }
    if (c === "show") return show();
    if (c === "exit") {
      say("Connection closed.", "dim");
      return done();
    }
    return invalid();
  }

  /* ── privileged EXEC ── */
  if (st.mode === "priv") {
    const c = abbrev(w0, ["configure", "show", "ping", "write", "copy", "disable", "exit"]);
    if (c === "configure") {
      if (abbrev(parts[1] ?? "", ["terminal"]) === "terminal") {
        setMode("conf");
        setDev({ reachedConf: true });
        say("Enter configuration commands, one per line. End with CNTL/Z.", "dim");
        return ok();
      }
      return invalid(at);
    }
    if (c === "show") return show();
    if (c === "ping") return ping(parts[1]);
    if (c === "write" || (c === "copy" && parts[1] && parts[2])) {
      setDev({ saved: true });
      say("Building configuration...");
      say("[OK]");
      return ok("good");
    }
    if (c === "disable" || c === "exit") {
      setMode("user");
      return done();
    }
    return invalid();
  }

  /* ── global config ── */
  if (st.mode === "conf") {
    const c = abbrev(w0, ["hostname", "interface", "ip", "vlan", "access-list", "line", "banner", "exit", "end"]);

    if (c === "hostname") {
      if (!parts[1]) return invalid();
      setDev({ hostname: parts[1].slice(0, 63) });
      return ok();
    }

    if (c === "interface") {
      const name = resolveInterface(parts.slice(1).join(""));
      if (!name) return invalid(at);
      /* Sub-interfaces are created the first time they're entered. */
      if (!d.interfaces[name]) setDev({ interfaces: { ...d.interfaces, [name]: blankIface() } });
      setMode("conf-if", { curIf: name });
      return done();
    }

    if (c === "ip") {
      const sub = abbrev(parts[1] ?? "", ["routing", "route", "dhcp", "nat"]);
      if (sub === "routing") {
        setDev({ ipRouting: true });
        return ok("good");
      }
      if (sub === "route") {
        const [, , dest, mask, via] = parts;
        if (ipOk(dest ?? "") && ipOk(mask ?? "") && ipOk(via ?? "")) {
          setDev({ routes: [...d.routes.filter((r) => !(r.dest === dest && r.mask === mask)), { dest, mask, via }] });
          return ok();
        }
        return invalid(at);
      }
      if (sub === "dhcp") {
        const dd = abbrev(parts[2] ?? "", ["pool", "excluded-address"]);
        if (dd === "pool" && parts[3]) {
          const name = parts[3].slice(0, 60);
          if (!d.dhcpPools[name]) setDev({ dhcpPools: { ...d.dhcpPools, [name]: { network: null } } });
          setMode("conf-dhcp", { curPool: name });
          return ok();
        }
        if (dd === "excluded-address" && ipOk(parts[3] ?? "") && (!parts[4] || ipOk(parts[4]))) return ok();
        return invalid(at);
      }
      if (sub === "nat") {
        if (
          abbrev(parts[2] ?? "", ["inside"]) === "inside" &&
          abbrev(parts[3] ?? "", ["source"]) === "source" &&
          parts[parts.length - 1].toLowerCase() === "overload"
        ) {
          setDev({ natOverload: true });
          return ok("good");
        }
        return invalid(at);
      }
      return invalid(at);
    }

    if (c === "vlan") {
      const n = Number(parts[1]);
      if (/^\d+$/.test(parts[1] ?? "") && n >= 1 && n <= 4094) {
        const id = String(n);
        if (!d.vlans.includes(id)) setDev({ vlans: [...d.vlans, id] });
        setMode("conf-vlan");
        return ok();
      }
      return invalid(at);
    }

    /* Accepted so NAT setups feel real; not graded. */
    if (c === "access-list") return ok();

    if (c === "line") {
      if (!abbrev(parts[1] ?? "", ["vty", "console"])) return invalid(at);
      setMode("conf-line");
      return done();
    }
    if (c === "banner") {
      const delim = parts[2] ?? "#";
      const text = cmd.split(delim)[1];
      setDev({ banner: text?.trim().slice(0, 200) || "WELCOME" });
      return ok();
    }
    if (c === "exit" || c === "end") {
      setMode("priv");
      return done();
    }
    return invalid();
  }

  /* ── interface config ── */
  if (st.mode === "conf-if" && st.curIf) {
    const name = st.curIf;
    const setIf = (patch: Partial<IfaceState>) =>
      setDev((dv) => ({ ...dv, interfaces: { ...dv.interfaces, [name]: { ...dv.interfaces[name], ...patch } } }));
    const c = abbrev(w0, ["ip", "no", "shutdown", "description", "speed", "switchport", "encapsulation", "exit", "end"]);

    if (c === "ip") {
      const sub = abbrev(parts[1] ?? "", ["address", "nat"]);
      if (sub === "address" && ipOk(parts[2] ?? "") && ipOk(parts[3] ?? "")) {
        setIf({ ip: parts[2], mask: parts[3] });
        return ok();
      }
      if (sub === "nat" && ["inside", "outside"].includes((parts[2] ?? "").toLowerCase())) return ok();
      return invalid(at);
    }
    if (c === "no") {
      if (abbrev(parts[1] ?? "", ["shutdown"]) === "shutdown") {
        setIf({ up: true });
        say(`%LINK-5-CHANGED: Interface ${name}, changed state to up`, "dim");
        say(`%LINEPROTO-5-UPDOWN: Line protocol on Interface ${name}, changed state to up`, "dim");
        return ok("good");
      }
      return invalid(at);
    }
    if (c === "shutdown") {
      setIf({ up: false });
      say(`%LINK-5-CHANGED: Interface ${name}, changed state to administratively down`, "dim");
      return done();
    }
    if (c === "description") {
      setIf({ desc: parts.slice(1).join(" ").slice(0, 120) });
      return ok();
    }
    if (c === "speed") {
      if (["10", "100", "1000", "auto"].includes(parts[1] ?? "")) {
        setIf({ speed: parts[1] });
        return ok();
      }
      return invalid(at);
    }
    if (c === "switchport") {
      const a = abbrev(parts[1] ?? "", ["mode", "access", "trunk"]);
      if (a === "mode") {
        const m = abbrev(parts[2] ?? "", ["access", "trunk"]);
        if (m === "access" || m === "trunk") {
          setIf({ mode: m });
          return ok();
        }
      }
      if (a === "access" && abbrev(parts[2] ?? "", ["vlan"]) === "vlan" && /^\d+$/.test(parts[3] ?? "")) {
        setIf({ accessVlan: String(Number(parts[3])) });
        return ok();
      }
      /* "switchport trunk allowed vlan ..." etc. is accepted but not graded. */
      if (a === "trunk" && parts[2]) return ok();
      return invalid(at);
    }
    if (c === "encapsulation") {
      if (!name.includes(".")) {
        say("% Encapsulation can only be set on a sub-interface.", "err");
        fx = "bad";
        return done();
      }
      if (abbrev(parts[1] ?? "", ["dot1q"]) === "dot1q" && /^\d+$/.test(parts[2] ?? "")) {
        setIf({ encap: String(Number(parts[2])) });
        return ok();
      }
      return invalid(at);
    }
    if (c === "exit") {
      setMode("conf", { curIf: null });
      return done();
    }
    if (c === "end") {
      setMode("priv", { curIf: null });
      return done();
    }
    return invalid();
  }

  /* ── DHCP pool config ── */
  if (st.mode === "conf-dhcp" && st.curPool) {
    const pool = st.curPool;
    const c = abbrev(w0, ["network", "default-router", "dns-server", "exit", "end"]);
    if (c === "network") {
      if (ipOk(parts[1] ?? "") && ipOk(parts[2] ?? "")) {
        setDev({ dhcpPools: { ...d.dhcpPools, [pool]: { network: `${parts[1]} ${parts[2]}` } } });
        return ok();
      }
      return invalid(at);
    }
    if (c === "default-router" || c === "dns-server") return ipOk(parts[1] ?? "") ? ok() : invalid(at);
    if (c === "exit") {
      setMode("conf", { curPool: null });
      return done();
    }
    if (c === "end") {
      setMode("priv", { curPool: null });
      return done();
    }
    return invalid();
  }

  /* ── VLAN config ── */
  if (st.mode === "conf-vlan") {
    const c = abbrev(w0, ["name", "exit", "end"]);
    if (c === "name") return parts[1] ? ok() : invalid(at);
    if (c === "exit") {
      setMode("conf");
      return done();
    }
    if (c === "end") {
      setMode("priv");
      return done();
    }
    return invalid();
  }

  /* ── line config ── */
  if (st.mode === "conf-line") {
    const c = abbrev(w0, ["password", "login", "exit", "end"]);
    if (c === "password") {
      if (!parts[1]) return invalid();
      setDev({ vtyPassword: parts[1].slice(0, 60) });
      return ok();
    }
    if (c === "login") {
      setDev({ vtyLogin: true });
      return ok();
    }
    if (c === "exit") {
      setMode("conf");
      return done();
    }
    if (c === "end") {
      setMode("priv");
      return done();
    }
    return invalid();
  }

  return invalid();

  /* ── show / ping (read the current state) ── */

  function show(): StepResult {
    const dv = st.device;
    const sub = parts[1]?.toLowerCase() ?? "";
    const what = (parts[2] ?? "").toLowerCase();
    const names = Object.keys(dv.interfaces);
    const physical = names.filter((n) => !n.includes("."));

    if (sub.startsWith("run")) {
      say("Building configuration...", "dim");
      say("!");
      say(`hostname ${dv.hostname}`);
      say("!");
      if (dv.ipRouting) say("ip routing");
      dv.vlans.forEach((v) => say(`vlan ${v}`));
      names.forEach((n) => {
        const i = dv.interfaces[n];
        say(`interface ${n}`);
        if (i.desc) say(` description ${i.desc}`);
        if (i.encap) say(` encapsulation dot1Q ${i.encap}`);
        if (i.mode) say(` switchport mode ${i.mode}`);
        if (i.accessVlan) say(` switchport access vlan ${i.accessVlan}`);
        if (i.speed) say(` speed ${i.speed}`);
        say(i.ip ? ` ip address ${i.ip} ${i.mask}` : " no ip address");
        say(i.up ? " no shutdown" : " shutdown");
        say("!");
      });
      Object.entries(dv.dhcpPools).forEach(([name, p]) => {
        say(`ip dhcp pool ${name}`);
        if (p.network) say(` network ${p.network}`);
        say("!");
      });
      dv.routes.forEach((r) => say(`ip route ${r.dest} ${r.mask} ${r.via}`));
      if (dv.natOverload) say("ip nat inside source ... overload");
      if (dv.banner) say(`banner motd ^C ${dv.banner} ^C`);
      if (dv.vtyPassword) {
        say("line vty 0 4");
        say(` password ${dv.vtyPassword}`);
        if (dv.vtyLogin) say(" login");
        say("!");
      }
      say("end");
      return done();
    }
    if (sub === "ip" && what.startsWith("rou")) {
      if (dv.routes.length === 0) say("Gateway of last resort is not set");
      dv.routes.forEach((r) => say(`S    ${r.dest} ${r.mask} [1/0] via ${r.via}`));
      return done();
    }
    if (sub === "ip") {
      say("Interface                  IP-Address      OK? Status");
      names.forEach((n) => {
        const i = dv.interfaces[n];
        say(n.padEnd(27) + (i.ip ?? "unassigned").padEnd(16) + "YES " + (i.up ? "up" : "administratively down"));
      });
      return done();
    }
    if (sub.startsWith("int") && what.startsWith("stat")) {
      say("Port      Status       Vlan    Speed");
      physical.forEach((n) => {
        const i = dv.interfaces[n];
        const vlan = i.mode === "trunk" ? "trunk" : (i.accessVlan ?? "1");
        say(shortIf(n).padEnd(10) + (i.up ? "connected" : "notconnect").padEnd(13) + vlan.padEnd(8) + (i.speed ?? "auto"));
      });
      setDev({ verified: true });
      return done();
    }
    if (sub.startsWith("int") && what.startsWith("tru")) {
      say("Port      Mode         Status");
      physical
        .filter((n) => dv.interfaces[n].mode === "trunk")
        .forEach((n) => say(shortIf(n).padEnd(10) + "on".padEnd(13) + (dv.interfaces[n].up ? "trunking" : "not-trunking")));
      setDev({ verified: true });
      return done();
    }
    if (sub.startsWith("vla")) {
      say("VLAN Name        Status    Ports");
      ["1", ...dv.vlans.filter((v) => v !== "1")].forEach((v) => {
        const ports = physical
          .filter((n) => {
            const i = dv.interfaces[n];
            if (i.mode === "trunk") return false;
            return v === "1" ? !i.accessVlan : i.accessVlan === v;
          })
          .map(shortIf)
          .join(", ");
        const name = v === "1" ? "default" : `VLAN${v.padStart(4, "0")}`;
        say(v.padEnd(5) + name.padEnd(12) + "active".padEnd(10) + ports);
      });
      setDev({ verified: true });
      return done();
    }
    if (sub.startsWith("ver")) {
      say("NetQuest IOS — Educational Build, Version 15.0");
      return done();
    }
    return invalid(parts[0].length + 1);
  }

  function ping(target?: string): StepResult {
    if (!target || !ipOk(target)) return invalid(5);
    const reachable = Object.values(st.device.interfaces).some((i) => i.ip === target && i.up);
    say("Type escape sequence to abort.", "dim");
    say(`Sending 5, 100-byte ICMP Echos to ${target}:`, "dim");
    say(reachable ? "!!!!!" : ".....");
    say(`Success rate is ${reachable ? 100 : 0} percent (${reachable ? 5 : 0}/5)`);
    if (reachable) fx = "good";
    return done();
  }
}

/** Replay a whole command log from a fresh device. */
export function replay(commands: readonly string[]): SimState {
  let st = freshSim();
  for (const c of commands.slice(0, MAX_COMMANDS)) st = step(st, c).state;
  return st;
}

/** Clean a log that came from the browser: strings only, trimmed to the limits. */
export function cleanLog(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, MAX_COMMANDS)
    .map((c) => (typeof c === "string" ? c.slice(0, MAX_COMMAND_LENGTH) : ""))
    .filter((c) => c.trim().length > 0);
}

/** How many objectives the device meets. */
export function objectivesMet(objectives: readonly PlayableObjective[], device: DeviceState) {
  return objectives.filter((o) => isObjectiveMet(o, device)).length;
}
