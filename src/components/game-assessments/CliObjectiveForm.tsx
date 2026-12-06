"use client";

import { useState } from "react";
import { OBJECTIVE_IFACES, OBJECTIVE_KINDS, describeObjective } from "@/lib/cli-types";
import type { CliObjectiveKind } from "@/db/schema";
import SubmitButton from "@/components/ui/SubmitButton";
import { inputCx, labelCx } from "./styles";
import { addCliObjective } from "@/app/(app)/admin/game-assessments/actions";

/* What to type in each field, per objective kind. */
const VALUE_HELP: Partial<Record<CliObjectiveKind, [string, string?]>> = {
  hostname: ["Hostname, e.g. R1"],
  interface_ip: ["Address, e.g. 192.168.1.1", "Mask, e.g. 255.255.255.0"],
  interface_desc: ["Description, e.g. LAN"],
  vty_password: ["Password, e.g. cisco"],
  dhcp_pool: ["Pool name, e.g. LAN"],
  static_route: ["Network and mask, e.g. 10.0.0.0 255.0.0.0", "Next hop, e.g. 192.168.1.2"],
  port_speed: ["Speed: 10, 100, 1000 or auto"],
  vlan_assign: ["VLAN number, e.g. 10"],
  vlan_create: ["VLAN number, e.g. 10"],
  router_trunk: ["VLAN number for dot1q, e.g. 10"],
};

/** Add-objective form: only the fields the chosen objective needs are shown. */
export default function CliObjectiveForm({ assessmentId }: { assessmentId: number }) {
  const [kind, setKind] = useState<CliObjectiveKind>("hostname");
  const [iface, setIface] = useState(OBJECTIVE_IFACES[0]);
  const [value, setValue] = useState("");
  const [value2, setValue2] = useState("");
  const def = OBJECTIVE_KINDS.find((k) => k.kind === kind)!;
  const help = VALUE_HELP[kind] ?? ["Value"];
  const needs = (n: "iface" | "value" | "value2") => def.needs.includes(n);

  return (
    <form action={addCliObjective} className="space-y-4">
      <input type="hidden" name="assessmentId" value={assessmentId} />
      <div>
        <label htmlFor="obj-kind" className={labelCx}>The student has to</label>
        <select id="obj-kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value as CliObjectiveKind)} className={inputCx}>
          {OBJECTIVE_KINDS.map((k) => (
            <option key={k.kind} value={k.kind}>{k.label}</option>
          ))}
        </select>
      </div>
      {needs("iface") && (
        <div>
          <label htmlFor="obj-iface" className={labelCx}>Interface</label>
          <select id="obj-iface" name="iface" value={iface} onChange={(e) => setIface(e.target.value)} className={inputCx}>
            {OBJECTIVE_IFACES.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
      )}
      {needs("value") && (
        <div>
          <label htmlFor="obj-value" className={labelCx}>{help[0]}</label>
          <input id="obj-value" name="value" required value={value} onChange={(e) => setValue(e.target.value)} maxLength={120} className={inputCx} autoComplete="off" />
        </div>
      )}
      {needs("value2") && (
        <div>
          <label htmlFor="obj-value2" className={labelCx}>{help[1] ?? "Second value"}</label>
          <input id="obj-value2" name="value2" required value={value2} onChange={(e) => setValue2(e.target.value)} maxLength={120} className={inputCx} autoComplete="off" />
        </div>
      )}
      <p className="rounded-[10px] border border-[var(--color-line)] px-3 py-2 text-sm text-[var(--color-muted)]">
        Students see: <span className="text-[var(--color-text)]">{describeObjective({ kind, iface, value: value || null, value2: value2 || null })}</span>
      </p>
      <SubmitButton className="btn btn-primary">Add objective</SubmitButton>
    </form>
  );
}
