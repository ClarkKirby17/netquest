import type { PlayableObjective } from "@/lib/cli-types";
import { shortIf } from "@/lib/cli-types";
import type { ReactNode } from "react";

/* ══════════════════════════════════════════════════════════════
   NET CLI TOPOLOGY DIAGRAM

   Drawn from the run's own objectives, so every scenario gets its own
   picture: the ISP link on the left, the router in the middle, the LAN
   (or the switch with its VLANs) on the right. Pure SVG, no assets.
   ══════════════════════════════════════════════════════════════ */

const toNum = (ip: string) => ip.split(".").reduce((n, o) => n * 256 + (Number(o) & 255), 0);
const toIp = (n: number) => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join(".");
const prefix = (mask: string) => mask.split(".").reduce((n, o) => n + (Number(o) & 255).toString(2).replace(/0/g, "").length, 0);
const network = (ip: string, mask: string) => `${toIp((toNum(ip) & toNum(mask)) >>> 0)}/${prefix(mask)}`;

type Lan = { port: string; ip: string; mask: string; desc?: string; dhcp?: string };
type Vlan = { id: string; ip?: string; mask?: string; access?: string; dhcp?: string };

function readTopology(objectives: PlayableObjective[]) {
  const by = (k: string) => objectives.filter((o) => o.kind === k);
  const host = by("hostname")[0]?.value ?? "Router";
  const dhcp = by("dhcp_pool").map((o) => o.value ?? "").filter(Boolean);
  const gw = by("static_route").find((o) => o.value === "0.0.0.0 0.0.0.0")?.value2 ?? null;
  const ips = by("interface_ip").filter((o) => o.iface && o.value && o.value2);
  const physical = ips.filter((o) => !o.iface!.includes("."));
  const wanObj = physical.find((o) => o.value2 === "255.255.255.252");
  const wan = wanObj ? { port: wanObj.iface!, ip: wanObj.value!, mask: wanObj.value2! } : null;
  const lans: Lan[] = physical
    .filter((o) => o !== wanObj)
    .map((o) => ({
      port: o.iface!,
      ip: o.value!,
      mask: o.value2!,
      desc: by("interface_desc").find((d) => d.iface === o.iface)?.value ?? undefined,
    }));

  /* Router-on-a-stick: sub-interfaces with a dot1q VLAN, plus switch ports. */
  const subIps = ips.filter((o) => o.iface!.includes("."));
  const trunks = by("router_trunk");
  const subParents = new Set([...subIps, ...trunks].map((o) => o.iface!.split(".")[0]));
  const stickPort = [...subParents][0] ?? null;
  const vlanIds = Array.from(new Set([...by("vlan_create").map((o) => o.value ?? ""), ...trunks.map((o) => o.value ?? "")].filter(Boolean)));
  const vlans: Vlan[] = vlanIds.map((id) => {
    const trunk = trunks.find((t) => t.value === id);
    const sub = trunk ? subIps.find((s) => s.iface === trunk.iface) : undefined;
    return {
      id,
      ip: sub?.value ?? undefined,
      mask: sub?.value2 ?? undefined,
      access: by("vlan_assign").find((a) => a.value === id)?.iface ?? undefined,
    };
  });
  const switchTrunk = by("trunk_port")[0]?.iface ?? null;

  /* One DHCP pool and one LAN (or VLAN): attach the pool to it. */
  if (dhcp.length && lans.length) lans[0].dhcp = dhcp[0];
  else if (dhcp.length && vlans.length) vlans[0].dhcp = dhcp[0];

  const remote = by("vty_password").length > 0 || by("vty_login").length > 0;
  return { host, wan, gw, lans, stickPort, vlans, switchTrunk, remote };
}

/* ── icons, Packet Tracer style (drawn around a centre point) ── */

const BLUE = "#1f6fd1", BLUE_D = "#174f97", BLUE_L = "#5aa2f0";
const RED = "#d23c3c", GREEN = "#6fbf3a", GREY = "#8a94a3", INK = "#1d2733", MUTED = "#5b6675";

function RouterIcon({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="5" rx="27" ry="10" fill={BLUE_D} />
      <rect x="-27" y="-4" width="54" height="9" fill={BLUE_D} />
      <ellipse cx="0" cy="-4" rx="27" ry="10" fill={BLUE_L} />
      <path d="M-14 -4 h28 M-14 -4 l5 -3 M-14 -4 l5 3 M14 -4 l-5 -3 M14 -4 l-5 3" stroke="#fff" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </g>
  );
}

function SwitchIcon({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-30 -6 L-20 -15 L32 -15 L22 -6 Z" fill={BLUE_L} />
      <path d="M22 -6 L32 -15 L32 3 L22 12 Z" fill={BLUE_D} />
      <rect x="-30" y="-6" width="52" height="18" fill={BLUE} />
      <path d="M-20 0 h28 m-5 -3 l5 3 l-5 3 M12 6 h-28 m5 -3 l-5 3 l5 3" stroke="#fff" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    </g>
  );
}

function PcIcon({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-12" y="-11" width="24" height="16" rx="2" fill={BLUE_D} />
      <rect x="-9.5" y="-8.5" width="19" height="11" fill={BLUE_L} />
      <path d="M-7 10 h14 M0 5 v5" stroke={BLUE_D} strokeWidth="2" strokeLinecap="round" />
    </g>
  );
}

function Cloud({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-26 9 a10 10 0 0 1 0-19 a14 14 0 0 1 24-8 a13 13 0 0 1 23 6 a10 10 0 0 1 3 21 z" fill="#eef2f7" stroke={GREY} strokeWidth="1.4" />
      <text x="0" y="4" textAnchor="middle" className="dg-name">ISP</text>
    </g>
  );
}

function T({ x, y, c = "dg-small", a = "middle", children }: { x: number; y: number; c?: string; a?: "start" | "middle" | "end"; children: ReactNode }) {
  return <text x={x} y={y} textAnchor={a} className={c}>{children}</text>;
}

export default function CliDiagram({ objectives, className }: { objectives: PlayableObjective[]; className?: string }) {
  const t = readTopology(objectives);
  const stick = t.vlans.length > 0;
  const lan = t.lans[0];
  const W = 560, H = stick ? 290 : 262;
  const RX = t.wan ? 230 : 150, RY = 78;
  const SX = t.wan ? 430 : 400, SY = 78;
  const title = stick ? "Router-on-a-Stick Setup" : t.wan ? "Branch Router Setup" : "Single LAN Setup";
  const pcs = stick
    ? t.vlans.slice(0, 2).map((v, i) => ({ x: SX - 62 + i * 124, name: `PC${i + 1}`, role: `VLAN ${v.id}${v.access ? ` · ${shortIf(v.access)}` : ""}`, v }))
    : [0, 1].map((i) => ({ x: SX - 40 + i * 80, name: `PC${i + 1}`, role: "LAN host", v: null as Vlan | null }));
  const legend = [
    ...(t.wan ? [{ color: GREY, dash: true, text: `WAN link (${shortIf(t.wan.port)})` }] : []),
    stick
      ? { color: RED, dash: false, text: `Trunk link (${t.stickPort ? shortIf(t.stickPort) : "router"} to ${t.switchTrunk ? shortIf(t.switchTrunk) : "switch"})` }
      : { color: RED, dash: false, text: `LAN link (${lan ? shortIf(lan.port) : "router"})` },
    { color: GREEN, dash: false, text: stick ? "Access links (VLAN ports)" : "Access links (switch ports)" },
  ];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label={`${title}: ${t.host}`}>
      <style>{`
        .dg-name { font: 700 12px Arial, Helvetica, sans-serif; fill: ${INK}; }
        .dg-role { font: 10px Arial, Helvetica, sans-serif; fill: ${MUTED}; }
        .dg-small { font: 10px Arial, Helvetica, sans-serif; fill: ${INK}; }
        .dg-title { font: 700 13px Arial, Helvetica, sans-serif; fill: ${BLUE}; }
      `}</style>
      <rect width={W} height={H} rx="10" fill="#ffffff" />

      {/* WAN to the ISP */}
      {t.wan && (
        <>
          <line x1="78" y1={RY} x2={RX - 28} y2={RY} stroke={GREY} strokeWidth="2" strokeDasharray="6 4" />
          <Cloud x={50} y={RY} />
          <T x={(78 + RX - 28) / 2} y={RY - 8}>{`${shortIf(t.wan.port)} · ${t.wan.ip}/${prefix(t.wan.mask)}`}</T>
          {t.gw && <T x={10} y={RY + 28} a="start" c="dg-role">{`next hop ${t.gw}`}</T>}
        </>
      )}

      {/* router */}
      <T x={RX} y={RY - 34} c="dg-name">{t.host}</T>
      <T x={RX} y={RY - 22} c="dg-role">Gateway router</T>
      <RouterIcon x={RX} y={RY} />
      <T x={RX} y={RY + 32} c="dg-role">{stick ? "Router side of the trunk" : t.remote ? "Remote access: VTY login" : `LAN gateway ${lan?.ip ?? ""}`}</T>
      {stick && <T x={RX} y={RY + 44} c="dg-role">{`sub-interfaces ${t.vlans.map((v) => "." + v.id).join(", ")}`}</T>}
      {(lan?.dhcp || t.vlans[0]?.dhcp) && (
        <T x={RX} y={RY + (stick ? 56 : 44)} c="dg-role">
          {lan?.dhcp ? `DHCP pool ${lan.dhcp} for the LAN` : `DHCP pool ${t.vlans[0].dhcp} for VLAN ${t.vlans[0].id}`}
        </T>
      )}

      {/* router to switch */}
      <line x1={RX + 28} y1={RY} x2={SX - 32} y2={SY} stroke={RED} strokeWidth="2" />
      <T x={(RX + SX) / 2} y={RY - 8}>
        {stick ? `${t.stickPort ? shortIf(t.stickPort) : ""} · Trunk-to-Router` : lan ? `${shortIf(lan.port)} · ${lan.ip}/${prefix(lan.mask)}` : ""}
      </T>
      <T x={(RX + SX) / 2} y={RY + 16} c="dg-role">
        {stick ? "trunk (802.1Q) · all VLANs" : lan?.desc ? `description "${lan.desc}"` : "LAN link"}
      </T>

      {/* switch */}
      <T x={SX} y={SY - 34} c="dg-name">{stick ? "SW1" : "LAN switch"}</T>
      <T x={SX} y={SY - 22} c="dg-role">{stick && t.switchTrunk ? `trunk port ${shortIf(t.switchTrunk)}` : stick ? "VLAN switch" : lan ? `network ${network(lan.ip, lan.mask)}` : "Access switch"}</T>
      <SwitchIcon x={SX} y={SY} />

      {/* hosts */}
      {pcs.map((p) => (
        <g key={p.name}>
          <line x1={SX + (p.x < SX ? -8 : 8)} y1={SY + 12} x2={p.x} y2={SY + 74} stroke={GREEN} strokeWidth="2" />
          <PcIcon x={p.x} y={SY + 86} />
          <T x={p.x} y={SY + 114} c="dg-name">{p.name}</T>
          <T x={p.x} y={SY + 126} c="dg-role">{p.role}</T>
          {p.v?.ip && p.v.mask && <T x={p.x} y={SY + 138} c="dg-role">{network(p.v.ip, p.v.mask)}</T>}
          {p.v?.ip && <T x={p.x} y={SY + 150} c="dg-role">{`gateway ${p.v.ip}`}</T>}
        </g>
      ))}

      {/* legend + title */}
      {legend.map((l, i) => (
        <g key={l.text} transform={`translate(18 ${H - 20 - (legend.length - 1 - i) * 15})`}>
          <line x1="0" y1="-3" x2="22" y2="-3" stroke={l.color} strokeWidth="2" strokeDasharray={l.dash ? "5 3" : undefined} />
          <text x="30" y="0" className="dg-role">{l.text}</text>
        </g>
      ))}
      <T x={W - 16} y={H - 14} a="end" c="dg-title">{title}</T>
    </svg>
  );
}
