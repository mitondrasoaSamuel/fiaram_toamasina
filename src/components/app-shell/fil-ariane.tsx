"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { toutesLesEntrees } from "./nav";
import { useShell } from "./app-shell";

/** Fil d'Ariane déduit du menu : Section › Page. */
export function FilAriane() {
  const t = useTranslations("nav");
  const chemin = usePathname();
  const { permissions } = useShell();
  const entrees = toutesLesEntrees(permissions);
  // Entrée la plus spécifique correspondant au chemin
  const e = entrees
    .filter((i) => chemin === i.href || chemin.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];

  if (!e) {
    // Pages hors menu
    if (chemin !== "/profil") return null;
    return (
      <nav aria-label="Fil d'Ariane" className="min-w-0">
        <span className="text-foreground text-sm font-medium">{t("profil")}</span>
      </nav>
    );
  }
  const memeNom = e.section === e.cle;
  return (
    <nav aria-label="Fil d'Ariane" className="min-w-0">
      <ol className="flex items-center gap-1.5 text-sm">
        {!memeNom && (
          <>
            <li className="text-muted-foreground hidden truncate sm:block">{t(e.section)}</li>
            <li aria-hidden className="text-muted-foreground/60 hidden sm:block">
              <ChevronRight className="size-3.5" />
            </li>
          </>
        )}
        <li className="truncate">
          <Link href={e.href} aria-current="page" className="text-foreground font-medium">
            {t(e.cle)}
          </Link>
        </li>
      </ol>
    </nav>
  );
}
