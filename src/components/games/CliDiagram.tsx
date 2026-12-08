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

function RouterLayout({ objectives, className }: { objectives: PlayableObjective[]; className?: string }) {
  const t = readTopology(objectives);
  const stick = t.vlans.length > 0;
  const lan = t.lans[0];
  const W = 560, H = stick ? 290 : 262;
  const RX = t.wan ? 230 : 150, RY = 78;
  const SX = t.wan ? 430 : 400, SY = 78;
  const title = "Router-to-Switch Integration";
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
        .dg-you { font: 700 8.5px Arial, Helvetica, sans-serif; fill: #0b7a5c; letter-spacing: .02em; }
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
      <You x={RX} y={RY - 48} />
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
      <T x={SX} y={SY - 34} c="dg-name">{lan?.desc?.startsWith("TO-") ? lan.desc.slice(3) : stick ? "SW1" : "LAN switch"}</T>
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


/* ── switch-centred layouts (Inter-Switch, Star) ── */

type SwitchView = {
  host: string;
  trunks: { port: string; peer: string | null; speed?: string }[];
  access: { port: string; vlan: string | null; desc?: string; speed?: string }[];
  vlans: string[];
  remote: boolean;
  banner: boolean;
};

function readSwitch(objectives: PlayableObjective[]): SwitchView {
  const by = (k: string) => objectives.filter((o) => o.kind === k);
  const desc = (iface: string) => by("interface_desc").find((d) => d.iface === iface)?.value ?? undefined;
  const speed = (iface: string) => by("port_speed").find((d) => d.iface === iface)?.value ?? undefined;
  return {
    host: by("hostname")[0]?.value ?? "SW1",
    trunks: by("trunk_port").map((o) => {
      const d = desc(o.iface!);
      return { port: o.iface!, peer: d?.startsWith("TO-") ? d.slice(3) : d ?? null, speed: speed(o.iface!) };
    }),
    access: by("access_port").map((o) => ({
      port: o.iface!,
      vlan: by("vlan_assign").find((v) => v.iface === o.iface)?.value ?? null,
      desc: desc(o.iface!),
      speed: speed(o.iface!),
    })),
    vlans: by("vlan_create").map((o) => o.value ?? "").filter(Boolean),
    remote: by("vty_password").length > 0 || by("vty_login").length > 0,
    banner: by("banner").length > 0,
  };
}

/* A small "you" tag over the device the player configures. */
function You({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-34" y="-9" width="68" height="14" rx="7" fill="#e7fbf2" stroke="#0b7a5c" strokeWidth="1" />
      <text x="0" y="1.5" textAnchor="middle" className="dg-you">you configure</text>
    </g>
  );
}

const STYLE = `
  .dg-name { font: 700 12px Arial, Helvetica, sans-serif; fill: ${INK}; }
  .dg-role { font: 10px Arial, Helvetica, sans-serif; fill: ${MUTED}; }
  .dg-small { font: 10px Arial, Helvetica, sans-serif; fill: ${INK}; }
  .dg-title { font: 700 13px Arial, Helvetica, sans-serif; fill: ${BLUE}; }
  .dg-you { font: 700 8.5px Arial, Helvetica, sans-serif; fill: #0b7a5c; letter-spacing: .02em; }
`;

function Legend({ items, H }: { items: { color: string; text: string }[]; H: number }) {
  return (
    <>
      {items.map((l, i) => (
        <g key={l.text} transform={`translate(18 ${H - 20 - (items.length - 1 - i) * 15})`}>
          <line x1="0" y1="-3" x2="22" y2="-3" stroke={l.color} strokeWidth="2" />
          <text x="30" y="0" className="dg-role">{l.text}</text>
        </g>
      ))}
    </>
  );
}

const portVlan = (a: SwitchView["access"][number]) =>
  [shortIf(a.port), a.vlan ? `VLAN ${a.vlan}` : "access", a.speed ? `${a.speed} Mb/s` : null].filter(Boolean).join(" · ");

function InterSwitchLayout({ objectives, className }: { objectives: PlayableObjective[]; className?: string }) {
  const v = readSwitch(objectives);
  const W = 560, H = 300;
  const S1 = { x: 160, y: 92 };
  const peers = v.trunks.slice(0, 2);
  const peerPos = peers.length > 1 ? [{ x: 430, y: 70 }, { x: 430, y: 175 }] : [{ x: 430, y: 92 }];
  const pcs = v.access.slice(0, 2).map((a, i) => ({ a, x: v.access.length > 1 ? 105 + i * 150 : 160, y: 192 }));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label={`Inter-switch topology: ${v.host}`}>
      <style>{STYLE}</style>
      <rect width={W} height={H} rx="10" fill="#ffffff" />

      {peers.map((p, i) => {
        const P = peerPos[i];
        return (
          <g key={p.port}>
            <line x1={S1.x + 30} y1={S1.y} x2={P.x - 30} y2={P.y} stroke={RED} strokeWidth="2" />
            <T x={(S1.x + P.x) / 2 + 8} y={(S1.y + P.y) / 2 - 7}>
              {`${shortIf(p.port)} · trunk${p.speed ? ` · ${p.speed} Mb/s` : ""}`}
            </T>
            <T x={P.x} y={P.y - 34} c="dg-name">{p.peer ?? `SW${i + 2}`}</T>
            <T x={P.x} y={P.y - 22} c="dg-role">Neighbour switch</T>
            <SwitchIcon x={P.x} y={P.y} />
          </g>
        );
      })}

      <You x={S1.x} y={S1.y - 52} />
      <T x={S1.x} y={S1.y - 34} c="dg-name">{v.host}</T>
      <T x={S1.x} y={S1.y - 22} c="dg-role">{v.vlans.length ? `VLANs ${v.vlans.join(", ")}` : "Access switch"}</T>
      <SwitchIcon x={S1.x} y={S1.y} />
      {(v.remote || v.banner) && (
        <T x={S1.x} y={S1.y + 28} c="dg-role">{[v.remote && "VTY login", v.banner && "MOTD banner"].filter(Boolean).join(" · ")}</T>
      )}

      {pcs.map(({ a, x, y }, i) => (
        <g key={a.port}>
          <line x1={S1.x + (x < S1.x ? -8 : x > S1.x ? 8 : 0)} y1={S1.y + 12} x2={x} y2={y - 12} stroke={GREEN} strokeWidth="2" />
          <PcIcon x={x} y={y} />
          <T x={x} y={y + 26} c="dg-name">{a.desc ?? `PC${i + 1}`}</T>
          <T x={x} y={y + 38} c="dg-role">{portVlan(a)}</T>
        </g>
      ))}

      <Legend H={H} items={[{ color: RED, text: "Trunk links (switch to switch)" }, { color: GREEN, text: "Access links (PC ports)" }]} />
      <T x={W - 16} y={H - 14} a="end" c="dg-title">Inter-Switch Connectivity</T>
    </svg>
  );
}

function StarLayout({ objectives, className }: { objectives: PlayableObjective[]; className?: string }) {
  const v = readSwitch(objectives);
  const W = 560, H = 300;
  const HUB = { x: 290, y: 125 };
  const up = v.trunks[0] ?? null;
  const spots = [{ x: 480, y: 125 }, { x: 230, y: 212 }, { x: 410, y: 212 }, { x: 110, y: 150 }];
  const pcs = v.access.slice(0, 4).map((a, i) => ({ a, ...spots[i] }));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label={`Star topology: ${v.host}`}>
      <style>{STYLE}</style>
      <rect width={W} height={H} rx="10" fill="#ffffff" />

      {up && (
        <g>
          <line x1={110} y1={56} x2={HUB.x - 30} y2={HUB.y - 6} stroke={RED} strokeWidth="2" />
          <T x={110} y={22} c="dg-name">{up.peer ?? "R1"}</T>
          <T x={110} y={34} c="dg-role">Gateway router</T>
          <RouterIcon x={110} y={56} />
          <T x={150} y={112} a="end">{`${shortIf(up.port)} · trunk uplink`}</T>
        </g>
      )}

      {pcs.map(({ a, x, y }, i) => (
        <g key={a.port}>
          <line x1={HUB.x} y1={HUB.y} x2={x} y2={y - (y > HUB.y + 20 ? 12 : 0)} stroke={GREEN} strokeWidth="2" />
          <PcIcon x={x} y={y} />
          <T x={x} y={y + 26} c="dg-name">{a.desc ?? `PC${i + 1}`}</T>
          <T x={x} y={y + 38} c="dg-role">{portVlan(a)}</T>
        </g>
      ))}

      <You x={HUB.x} y={HUB.y - 50} />
      <T x={HUB.x} y={HUB.y - 34} c="dg-name">{v.host}</T>
      <T x={HUB.x} y={HUB.y - 22} c="dg-role">{v.vlans.length ? `Hub switch · VLANs ${v.vlans.join(", ")}` : "Hub switch"}</T>
      <SwitchIcon x={HUB.x} y={HUB.y} />
      {(v.remote || v.banner) && (
        <T x={HUB.x} y={HUB.y + 28} c="dg-role">{[v.remote && "VTY login", v.banner && "MOTD banner"].filter(Boolean).join(" · ")}</T>
      )}

      <Legend H={H} items={[...(up ? [{ color: RED, text: "Trunk uplink (to the router)" }] : []), { color: GREEN, text: "Access links (hub ports)" }]} />
      <T x={W - 16} y={H - 14} a="end" c="dg-title">Star Topology</T>
    </svg>
  );
}

/** The run's topology, drawn from its own objectives. `topology` picks the
 *  layout; without it the layout is guessed from the objectives. */
export default function CliDiagram({
  objectives,
  className,
  topology,
}: {
  objectives: PlayableObjective[];
  className?: string;
  topology?: string | null;
}) {
  const routerish = objectives.some((o) => ["interface_ip", "router_trunk", "static_route", "nat_overload", "dhcp_pool"].includes(o.kind));
  const kind =
    topology ??
    (routerish ? "router-switch" : objectives.some((o) => o.kind === "interface_desc" && /^TO-.*SW/i.test(o.value ?? "")) ? "inter-switch" : "star");
  if (kind === "inter-switch") return <InterSwitchLayout objectives={objectives} className={className} />;
  if (kind === "star") return <StarLayout objectives={objectives} className={className} />;
  return <RouterLayout objectives={objectives} className={className} />;
}
