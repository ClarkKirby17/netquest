import { describe, expect, it } from "vitest";
import { cleanLog, freshSim, objectivesMet, promptFor, replay, step, MAX_COMMANDS } from "@/lib/cli-sim";
import { describeObjective, type PlayableObjective } from "@/lib/cli-types";

const obj = (kind: PlayableObjective["kind"], iface: string | null = null, value: string | null = null, value2: string | null = null, id = 1): PlayableObjective => ({
  id, kind, iface, value, value2, label: describeObjective({ kind, iface, value, value2 }),
});

const STARTER = [
  obj("reach_priv", null, null, null, 1),
  obj("reach_conf", null, null, null, 2),
  obj("hostname", null, "R1", null, 3),
  obj("interface_ip", "GigabitEthernet0/0", "192.168.1.1", "255.255.255.0", 4),
  obj("interface_up", "GigabitEthernet0/0", null, null, 5),
  obj("saved", null, null, null, 6),
];

describe("cli simulator", () => {
  it("walks the modes with abbreviations and updates the prompt", () => {
    let st = freshSim();
    expect(promptFor(st)).toBe("Router>");
    st = step(st, "en").state;
    expect(promptFor(st)).toBe("Router#");
    st = step(st, "conf t").state;
    expect(promptFor(st)).toBe("Router(config)#");
    st = step(st, "hostname R1").state;
    expect(promptFor(st)).toBe("R1(config)#");
    st = step(st, "int g0/0").state;
    expect(promptFor(st)).toBe("R1(config-if)#");
    st = step(st, "end").state;
    expect(promptFor(st)).toBe("R1#");
  });

  it("rejects bad input with an error and no state change", () => {
    const st = freshSim();
    const r = step(st, "configure terminal"); // not allowed in user mode
    expect(r.fx).toBe("bad");
    expect(r.out.some((l) => l.tone === "err")).toBe(true);
    expect(r.state.device).toEqual(st.device);
  });

  it("any valid path meets the starter objectives", () => {
    const a = ["enable", "configure terminal", "hostname R1", "interface GigabitEthernet0/0", "ip address 192.168.1.1 255.255.255.0", "no shutdown", "end", "write memory"];
    const b = ["en", "conf t", "int g0/0", "ip add 192.168.1.1 255.255.255.0", "no shut", "exit", "hostname R1", "end", "copy run start"];
    expect(objectivesMet(STARTER, replay(a).device)).toBe(6);
    expect(objectivesMet(STARTER, replay(b).device)).toBe(6);
  });

  it("partial work scores partially", () => {
    expect(objectivesMet(STARTER, replay(["en", "conf t", "hostname R2"]).device)).toBe(2);
  });

  it("a wrong address does not count", () => {
    const log = ["en", "conf t", "int g0/0", "ip address 192.168.1.2 255.255.255.0"];
    expect(objectivesMet([STARTER[3]], replay(log).device)).toBe(0);
  });

  it("show commands mark verification", () => {
    expect(replay(["en", "show vlan brief"]).device.verified).toBe(true);
  });

  it("cleanLog keeps strings only and caps length and count", () => {
    expect(cleanLog("nope")).toEqual([]);
    expect(cleanLog(["en", 5, null, "  ", "conf t"])).toEqual(["en", "conf t"]);
    expect(cleanLog(["x".repeat(500)])[0]).toHaveLength(200);
    expect(cleanLog(Array.from({ length: MAX_COMMANDS + 50 }, () => "en"))).toHaveLength(MAX_COMMANDS);
  });

  it("replay never throws on junk", () => {
    expect(() => replay(["", "?", "int", "ip route", "vlan 99999", "banner motd #hi#", "\u0000", "en", "conf t", "int g9/9"])).not.toThrow();
  });
});
