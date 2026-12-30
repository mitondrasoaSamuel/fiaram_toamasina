"use client";

import { useTranslations } from "next-intl";
import { Menu, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FilAriane } from "./fil-ariane";
import { LangueSwitch } from "./langue-switch";
import { ThemeSwitch } from "./theme-switch";
import { Notifications } from "./notifications";
import { ProfilMenu } from "./profil-menu";

export function Topbar({ onMenu, onRecherche }: { onMenu: () => void; onRecherche: () => void }) {
  const t = useTranslations("header");
  const tNav = useTranslations("nav");
  return (
    <header className="bg-canvas sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 px-1 sm:gap-3">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onMenu} aria-label={tNav("menu")}>
        <Menu className="size-5" />
      </Button>

      <FilAriane />

      <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={onRecherche}
          className="bg-card text-muted-foreground hover:text-foreground hidden h-9 w-56 items-center gap-2 rounded-lg px-3 text-sm transition-colors md:flex"
        >
          <Search className="size-4" />
          <span className="flex-1 text-left">{t("recherche")}</span>
          <kbd className="bg-muted rounded px-1.5 py-0.5 font-sans text-[11px]">Ctrl K</kbd>
        </button>
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onRecherche} aria-label={t("recherche")}>
          <Search className="size-[18px]" />
        </Button>
        <LangueSwitch />
        <ThemeSwitch />
        <Notifications />
        <ProfilMenu />
      </div>
    </header>
  );
}
