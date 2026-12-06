import { Sprout, Blocks, Cable, Car, CircleDot, Crosshair, Flashlight, DoorOpen, Grid3x3, Mail, Network, ServerCrash, ShieldHalf, Terminal, Zap } from "lucide-react";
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
