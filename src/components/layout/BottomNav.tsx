"use client";

import { CalendarDays, House, Layers, PersonStanding, Shirt, WandSparkles, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { isEnglish, tr } from "@/lib/i18n";

export const NAV_ITEMS: Array<{ href: string; label: string; icon: LucideIcon; shortEn?: string }> = [
  { href: "/", label: "Accueil", icon: House },
  { href: "/dressing/", label: "Dressing", icon: Shirt },
  { href: "/tenues/", label: "Tenues", icon: Layers },
  { href: "/generateur/", label: "Créer", icon: WandSparkles },
  { href: "/calendrier/", label: "Agenda", icon: CalendarDays },
  { href: "/cabine/", label: "Cabine", icon: PersonStanding, shortEn: "Fitting" },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname.startsWith(href.replace(/\/$/, ""));
}

/** Barre de navigation mobile, fixée en bas, respectant la zone sûre de l'iPhone. */
export function BottomNav() {
  const pathname = usePathname() || "/";

  return (
    <nav
      aria-label={tr("Navigation principale")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ivory/92 backdrop-blur-md"
      style={{ paddingBottom: "var(--safe-bottom)" }}
    >
      <ul className="mx-auto flex h-[var(--nav-height)] max-w-lg items-stretch justify-between px-1">
        {NAV_ITEMS.map(({ href, label, icon: Icon, shortEn }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-full flex-col items-center justify-center gap-1 text-[10.5px] tracking-wide transition-colors",
                  active ? "text-ink" : "text-taupe hover:text-mocha",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="nav-pill"
                    className="absolute top-2 h-8 w-12 rounded-full bg-blush/70"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <Icon className="relative size-[21px]" strokeWidth={active ? 1.9 : 1.5} />
                <span className={cn("relative", active && "font-semibold")}>{(isEnglish() && shortEn) || tr(label)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
