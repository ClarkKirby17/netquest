"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { OBJECTIVE_KINDS, describeObjective, type PlayableObjective } from "@/lib/cli-types";
import type { CliObjectiveKind } from "@/db/schema";
import { CLI_LEVELS, CLI_LEVEL_KEYS, CLI_TOPOLOGIES, CLI_TOPOLOGY_KEYS } from "@/lib/cli-levels";
import { IFACE_SUGGESTIONS, checkTask, expandIface } from "@/lib/cli-scenario-rules";
import CliDiagram from "@/components/games/CliDiagram";
import SubmitButton from "@/components/ui/SubmitButton";
import { inputCx, labelCx } from "@/components/game-assessments/styles";
import { saveScenario } from "../../actions";

type Row = { kind: string; iface: string; value: string; value2: string };

/* What to type in each field, per task type. */
const HELP: Partial<Record<CliObjectiveKind, [string, string?]>> = {
  hostname: ["Hostname, e.g. LAB-HUB"],
  interface_ip: ["Address, e.g. 192.168.1.1", "Mask, e.g. 255.255.255.0"],
  interface_desc: ["Description, e.g. TO-SW2"],
  vty_password: ["Password, e.g. cisco123"],
  dhcp_pool: ["Pool name, e.g. LAN"],
  static_route: ["Network and mask, e.g. 0.0.0.0 0.0.0.0", "Next hop, e.g. 10.0.0.2"],
  port_speed: ["Speed: 10, 100, 1000 or auto"],
  vlan_assign: ["VLAN number, e.g. 10"],
  vlan_create: ["VLAN number, e.g. 10"],
  router_trunk: ["dot1q VLAN number, e.g. 10"],
};
/* "Save the configuration" is added automatically as the last task. */
const KINDS = OBJECTIVE_KINDS.filter((k) => k.kind !== "saved" && k.kind !== "verify_port");

export default function ScenarioForm({
  assessmentId, variant, initial,
}: {
  assessmentId: number;
  variant: number | null;
  initial: { level: string; topology: string; title: string; briefing: string; tasks: Row[] };
}) {
  const [level, setLevel] = useState(initial.level);
  const [topology, setTopology] = useState(initial.topology);
  const [title, setTitle] = useState(initial.title);
  const [briefing, setBriefing] = useState(initial.briefing);
  const [rows, setRows] = useState<Row[]>(initial.tasks);

  const set = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: -1 | 1) =>
    setRows((r) => {
      const j = i + d;
      if (j < 0 || j >= r.length) return r;
      const n = [...r];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  const checks = rows.map((r) => checkTask(r));
  /* What students see (and the diagram): the valid tasks, then saving. */
  const preview: PlayableObjective[] = [
    ...checks.flatMap((c, i) => (c.ok ? [{ ...c.task, id: i + 1 }] : [])),
    { id: 999, kind: "saved" as CliObjectiveKind, iface: null, value: null, value2: null },
  ].map((t) => ({ ...t, label: describeObjective(t) }));
  const payload = JSON.stringify([...rows.map((r) => ({ ...r, iface: expandIface(r.iface) })), { kind: "saved" }]);

  return (
    <form action={saveScenario} className="mt-6 grid gap-6 xl:grid-cols-[1.15fr_1fr]">
      <input type="hidden" name="assessmentId" value={assessmentId} />
      {variant && <input type="hidden" name="variant" value={variant} />}
      <input type="hidden" name="tasks" value={payload} />

      <div className="space-y-5">
        <div className="nq-card space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sc-topology" className={labelCx}>Topology</label>
              <select id="sc-topology" name="topology" value={topology} onChange={(e) => setTopology(e.target.value)} className={inputCx}>
                {CLI_TOPOLOGY_KEYS.map((t) => (
                  <option key={t} value={t}>{CLI_TOPOLOGIES[t].label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sc-level" className={labelCx}>Level</label>
              <select id="sc-level" name="level" value={level} onChange={(e) => setLevel(e.target.value)} className={inputCx}>
                {CLI_LEVEL_KEYS.map((l) => (
                  <option key={l} value={l}>{CLI_LEVELS[l].label}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="sc-title" className={labelCx}>Site name</label>
            <input id="sc-title" name="title" required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Computer lab" className={inputCx} />
          </div>
          <div>
            <label htmlFor="sc-brief" className={labelCx}>Briefing (what students read in the terminal)</label>
            <textarea
              id="sc-brief"
              name="briefing"
              required
              rows={5}
              maxLength={1500}
              value={briefing}
              onChange={(e) => setBriefing(e.target.value)}
              placeholder="e.g. Set up the center of the star in the Computer lab. Name the switch LAB-HUB, make FastEthernet0/1 and FastEthernet0/2 access ports, and save."
              className={inputCx}
            />
            <p className="mt-1 text-xs text-[var(--color-muted)]">Mention every value the tasks check (names, ports, addresses), or students can&apos;t know them.</p>
          </div>
        </div>

        <div className="nq-card p-5">
          <h2 className="font-semibold">Graded tasks</h2>
          <p className="mt-0.5 text-sm text-[var(--color-muted)]">Students get one point per task met. &ldquo;Save the configuration&rdquo; is always added last.</p>
          <datalist id="iface-list">
            {IFACE_SUGGESTIONS.map((n) => <option key={n} value={n} />)}
          </datalist>

          <ol className="mt-4 space-y-3">
            {rows.map((r, i) => {
              const def = KINDS.find((k) => k.kind === r.kind) ?? KINDS[0];
              const help = HELP[def.kind] ?? ["Value"];
              const c = checks[i];
              return (
                <li key={i} className="rounded-[10px] border border-[var(--color-line)] p-3">
                  <div className="flex items-start gap-2">
                    <span className="mt-2.5 w-6 shrink-0 text-right font-[family-name:var(--font-mono-src)] text-xs text-[var(--color-muted)]">{i + 1}</span>
                    <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
                      <select
                        aria-label={`Task ${i + 1} type`}
                        value={def.kind}
                        onChange={(e) => set(i, { kind: e.target.value })}
                        className={inputCx + " sm:col-span-2"}
                      >
                        {KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
                      </select>
                      {def.needs.includes("iface") && (
                        <input
                          aria-label={`Task ${i + 1} interface`}
                          list="iface-list"
                          value={r.iface}
                          onChange={(e) => set(i, { iface: e.target.value })}
                          placeholder="Interface, e.g. FastEthernet0/1 or g0/0.10"
                          className={inputCx}
                        />
                      )}
                      {def.needs.includes("value") && (
                        <input aria-label={`Task ${i + 1} ${help[0]}`} value={r.value} onChange={(e) => set(i, { value: e.target.value })} placeholder={help[0]} className={inputCx} />
                      )}
                      {def.needs.includes("value2") && (
                        <input aria-label={`Task ${i + 1} ${help[1] ?? "second value"}`} value={r.value2} onChange={(e) => set(i, { value2: e.target.value })} placeholder={help[1] ?? "Second value"} className={inputCx} />
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col gap-1">
                      <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up" className="rounded p-1 text-[var(--color-muted)] hover:text-[var(--color-text)] disabled:opacity-30"><ArrowUp size={15} /></button>
                      <button type="button" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Move down" className="rounded p-1 text-[var(--color-muted)] hover:text-[var(--color-text)] disabled:opacity-30"><ArrowDown size={15} /></button>
                      <button type="button" onClick={() => setRows((x) => x.filter((_, j) => j !== i))} aria-label="Remove task" className="rounded p-1 text-[var(--color-alert)]"><Trash2 size={15} /></button>
                    </div>
                  </div>
                  <p className={"mt-2 pl-8 text-xs " + (c.ok ? "text-[var(--color-muted)]" : "text-[var(--color-warn)]")}>
                    {c.ok ? <>Students see: <span className="text-[var(--color-text)]">{describeObjective(c.task)}</span></> : c.error}
                  </p>
                </li>
              );
            })}
            <li className="rounded-[10px] border border-dashed border-[var(--color-line)] px-3 py-2.5 pl-11 text-sm text-[var(--color-muted)]">
              {rows.length + 1}. Save the configuration <span className="text-xs">(always last)</span>
            </li>
          </ol>

          <button type="button" onClick={() => setRows((r) => [...r, { kind: "hostname", iface: "", value: "", value2: "" }])} className="btn btn-ghost mt-4">
            <Plus size={16} /> Add task
          </button>
        </div>

        <div className="flex flex-wrap gap-3">
          <SubmitButton className="btn btn-primary px-6">{variant ? "Save site" : "Add site"}</SubmitButton>
          <a href={`/admin/assessment-task?level=${level}`} className="btn btn-ghost">Cancel</a>
        </div>
      </div>

      {/* live preview */}
      <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
        <div className="nq-card p-3">
          <p className="px-1 pb-2 text-sm font-semibold">Diagram students see</p>
          <div className="overflow-hidden rounded-[10px] border border-[var(--color-line)]">
            <CliDiagram objectives={preview} topology={topology} className="block h-auto w-full" />
          </div>
        </div>
        <div className="nq-card p-4">
          <p className="text-sm font-semibold">Objectives list in the terminal</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-[var(--color-muted)]">
            {preview.map((o) => <li key={o.id}>{o.label}</li>)}
          </ol>
          {briefing && (
            <p className="mt-3 rounded-[8px] border border-[var(--color-line)] p-3 text-xs leading-relaxed text-[var(--color-muted)]">{briefing}</p>
          )}
        </div>
      </aside>
    </form>
  );
}
