import { Sprout, Blocks, Cable, Car, CircleDot, Crosshair, Flashlight, DoorOpen, Grid3x3, Mail, Network, ServerCrash, ShieldHalf, Terminal, Zap, Split, Swords, Castle, Layers, Gauge, Rocket, Bomb, Skull, Truck, Guitar, Hammer, Moon, TowerControl, TrainFront, Footprints, ArrowLeftRight, Route, Waypoints, Scissors } from "lucide-react";
import type { AssessmentGame } from "@/db/schema";
import { cn } from "@/lib/utils";

/* Default tile art per game type (used when an arcade game has no cover). */
const ART: Record<AssessmentGame, { icon: typeof Car; cls: string }> = {
  "network-explorer": { icon: Network, cls: "nq-art-explorer" },
  "packet-jumper": { icon: Zap, cls: "nq-art-jumper" },
  "subnet-maze": { icon: Grid3x3, cls: "nq-art-maze" },
  "firewall-defense": { icon: ShieldHalf, cls: "nq-art-firewall" },
  "router-racing": { icon: Car, cls: "nq-art-racing" },
  "door-challenge": { icon: DoorOpen, cls: "nq-art-door" },
  "packet-run": { icon: Mail, cls: "nq-art-run" },
  "net-cli": { icon: Terminal, cls: "nq-art-cli" },
  "packet-invaders": { icon: Sprout, cls: "nq-art-invaders" },
  "botnet-boss": { icon: ServerCrash, cls: "nq-art-boss" },
  "bit-breaker": { icon: Blocks, cls: "nq-art-breaker" },
  "signal-snake": { icon: Cable, cls: "nq-art-snake" },
  "ping-pong": { icon: CircleDot, cls: "nq-art-pong" },
  "packet-storm": { icon: Crosshair, cls: "nq-art-storm" },
  "data-center-chase": { icon: Flashlight, cls: "nq-art-heist" },
  "mac-table-rush": { icon: Split, cls: "nq-art-switch" },
  "net-strike": { icon: Swords, cls: "nq-art-strike" },
  "console-quest": { icon: Castle, cls: "nq-art-quest" },
  "stack-drop": { icon: Layers, cls: "nq-art-stack" },
  "signal-racer": { icon: Gauge, cls: "nq-art-racer" },
  "bit-blaster": { icon: Rocket, cls: "nq-art-blaster" },
  "cable-crew": { icon: Cable, cls: "nq-art-cable" },
  "arp-bomber": { icon: Bomb, cls: "nq-art-bomber" },
  "binary-dead": { icon: Skull, cls: "nq-art-dead" },
  "packet-courier": { icon: Truck, cls: "nq-art-courier" },
  "frame-hero": { icon: Guitar, cls: "nq-art-hero" },
  "frame-forge": { icon: Hammer, cls: "nq-art-forge" },
  "night-shift": { icon: Moon, cls: "nq-art-night" },
  "net-defense": { icon: TowerControl, cls: "nq-art-defense" },
  "frame-express": { icon: TrainFront, cls: "nq-art-express" },
  "collision-course": { icon: Footprints, cls: "nq-art-course" },
  "switch-rush": { icon: ArrowLeftRight, cls: "nq-art-rush" },
  "hop-runner": { icon: Route, cls: "nq-art-hop" },
  "route-architect": { icon: Waypoints, cls: "nq-art-arch" },
  "frame-slicer": { icon: Scissors, cls: "nq-art-slicer" },
};

export default function GameArt({
  game,
  coverUrl,
  className,
  big = false,
}: {
  game: AssessmentGame;
  coverUrl?: string | null;
  className?: string;
  big?: boolean;
}) {
  const { icon: Icon, cls } = ART[game];
  return (
    <div
      className={cn("nq-art", !coverUrl && cls, className)}
      style={coverUrl ? { backgroundImage: `url(${JSON.stringify(coverUrl)})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}
      aria-hidden
    >
      {!coverUrl && <Icon className="nq-art-icon" size={big ? 120 : 64} strokeWidth={1.4} />}
    </div>
  );
}
