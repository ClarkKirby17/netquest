import { OBJECTIVE_KINDS } from "@/lib/cli-types";
import type { CliObjectiveKind } from "@/db/schema";

/* Rules for a NET CLI scenario an admin writes (one site of a topology ×
   level). Shared by the editor (hints as you type) and the server (the
   real check), so they can't disagree. Pure: safe on the client. */

export type TaskInput = { kind: string; iface?: string | null; value?: string | null; value2?: string | null };
export type CleanTask = { kind: CliObjectiveKind; iface: string | null; value: string | null; value2: string | null };

const IP = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
/* Ports the simulator has; Gigabit ports may carry a sub-interface (.10). */
export const IFACE_RE = /^(GigabitEthernet0\/[0-2](\.\d{1,4})?|FastEthernet0\/[1-4])$/;
export const IFACE_SUGGESTIONS = [
  "GigabitEthernet0/0", "GigabitEthernet0/1", "GigabitEthernet0/2",
  "FastEthernet0/1", "FastEthernet0/2", "FastEthernet0/3", "FastEthernet0/4",
  "GigabitEthernet0/0.10", "GigabitEthernet0/0.20",
];

/** "g0/1" → "GigabitEthernet0/1", "fa0/2" → "FastEthernet0/2"; others unchanged. */
export function expandIface(raw: string) {
  const s = raw.trim();
  const m = s.match(/^(g|gi|gig|gigabitethernet)\s*(0\/\d(?:\.\d{1,4})?)$/i) ?? s.match(/^(f|fa|fastethernet)\s*(0\/\d)$/i);
  if (!m) return s;
  return (m[1].toLowerCase().startsWith("g") ? "GigabitEthernet" : "FastEthernet") + m[2];
}

/** Check one task; returns the cleaned task or an error in plain words. */
export function checkTask(t: TaskInput): { ok: true; task: CleanTask } | { ok: false; error: string } {
  const def = OBJECTIVE_KINDS.find((k) => k.kind === t.kind);
  if (!def) return { ok: false, error: "Pick what the student has to do." };
  const field = (v: string | null | undefined) => (v ?? "").trim().slice(0, 120) || null;
  const task: CleanTask = {
    kind: def.kind,
    iface: def.needs.includes("iface") ? field(expandIface(t.iface ?? "")) : null,
    value: def.needs.includes("value") ? field(t.value) : null,
    value2: def.needs.includes("value2") ? field(t.value2) : null,
  };
  const missing = def.needs.find((n) => !task[n]);
  if (missing) return { ok: false, error: `"${def.label}" needs ${missing === "iface" ? "an interface" : "a value"}.` };
  if (task.iface && !IFACE_RE.test(task.iface)) {
    return { ok: false, error: `"${task.iface}" isn't a port on this device. Use GigabitEthernet0/0–0/2 (with .N for a sub-interface) or FastEthernet0/1–0/4.` };
  }
  if ((def.kind === "router_trunk" || def.kind === "sub_interface") && !task.iface?.includes(".")) {
    return { ok: false, error: `"${def.label}" needs a sub-interface, e.g. GigabitEthernet0/0.10.` };
  }
  if (def.kind === "interface_ip" && !(IP.test(task.value ?? "") && IP.test(task.value2 ?? ""))) {
    return { ok: false, error: "Address and mask must be dotted numbers, e.g. 192.168.1.1 and 255.255.255.0." };
  }
  if (def.kind === "static_route") {
    const [n, m] = (task.value ?? "").split(/\s+/);
    if (!(IP.test(n ?? "") && IP.test(m ?? "") && IP.test(task.value2 ?? ""))) {
      return { ok: false, error: 'Static route: network and mask like "0.0.0.0 0.0.0.0", next hop as an address.' };
    }
  }
  if (["vlan_create", "vlan_assign", "router_trunk"].includes(def.kind) && !/^\d{1,4}$/.test(task.value ?? "")) {
    return { ok: false, error: "VLAN numbers are 1–4094." };
  }
  if (def.kind === "port_speed" && !/^(10|100|1000|auto)$/.test(task.value ?? "")) {
    return { ok: false, error: "Port speed is 10, 100, 1000 or auto." };
  }
  return { ok: true, task };
}

/** Check a whole site. "Save the configuration" is required and always last. */
export function checkScenario(input: { title: string; briefing: string; tasks: TaskInput[] }) {
  const errors: string[] = [];
  const title = input.title.trim().slice(0, 80);
  const briefing = input.briefing.trim().slice(0, 1500);
  if (!title) errors.push("Give the site a name, e.g. Computer lab.");
  if (briefing.length < 20) errors.push("Write the briefing students read (what to configure), at least a sentence.");
  const tasks: CleanTask[] = [];
  input.tasks.forEach((t, i) => {
    const r = checkTask(t);
    if (r.ok) tasks.push(r.task);
    else errors.push(`Task ${i + 1}: ${r.error}`);
  });
  const real = tasks.filter((t) => t.kind !== "saved");
  if (real.length === 0) errors.push("Add at least one task besides saving.");
  if (!tasks.some((t) => t.kind === "saved")) errors.push('Add "Save the configuration": every run should end by saving.');
  const key = (t: CleanTask) => [t.kind, t.iface, t.value, t.value2].join("|");
  const seen = new Set<string>();
  const unique = real.filter((t) => (seen.has(key(t)) ? false : (seen.add(key(t)), true)));
  if (unique.length < real.length) errors.push("Two tasks are the same; remove the duplicate.");
  return { title, briefing, tasks: [...unique, { kind: "saved" as const, iface: null, value: null, value2: null }], errors };
}
