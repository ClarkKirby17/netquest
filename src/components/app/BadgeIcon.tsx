import {
  Award, BookOpen, Flame, Gamepad2, Gem, GraduationCap, Joystick, Layers, Layers3, Star, Target, Trophy, Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

/* Badge icons are stored as lucide kebab-case names. Only these are
   bundled: importing the whole icon library (`import * as Icons`) made
   every page that showed a badge compile ~1,600 icon files. Add a line
   here when a new badge uses a new icon; unknown names fall back to Award. */
const ICONS: Record<string, LucideIcon> = {
  award: Award,
  "book-open": BookOpen,
  flame: Flame,
  "gamepad-2": Gamepad2,
  gem: Gem,
  "graduation-cap": GraduationCap,
  joystick: Joystick,
  layers: Layers,
  "layers-3": Layers3,
  star: Star,
  target: Target,
  trophy: Trophy,
  zap: Zap,
};

export default function BadgeIcon({ name, size = 22 }: { name: string; size?: number }) {
  const Cmp = ICONS[name] ?? Award;
  return <Cmp size={size} />;
}
