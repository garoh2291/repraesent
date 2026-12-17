import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Globe,
  Handshake,
  Rocket,
  Settings2,
  Sparkles,
  Sun,
  Users,
  type LucideIcon,
} from "lucide-react";

/** Icons a guide section may use (help_sections.icon). Unknown names fall back to the book. */
export const GUIDE_ICONS: Record<string, LucideIcon> = {
  book: BookOpen,
  rocket: Rocket,
  sun: Sun,
  users: Users,
  handshake: Handshake,
  calendar: CalendarDays,
  chart: BarChart3,
  globe: Globe,
  settings: Settings2,
  sparkles: Sparkles,
};

export function guideIcon(name: string | null | undefined): LucideIcon {
  return (name && GUIDE_ICONS[name]) || BookOpen;
}
