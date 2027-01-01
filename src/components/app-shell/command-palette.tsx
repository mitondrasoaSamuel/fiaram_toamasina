"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { ArrowLeftRight, LogOut, Moon, Sun } from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { deconnexionAction } from "@/modules/auth/actions";
import { toutesLesEntrees } from "./nav";
import { useShell } from "./app-shell";

/** Recherche Ctrl+K : pages accessibles et actions rapides. */
export function CommandPalette({ ouverte, onOuverte }: { ouverte: boolean; onOuverte: (o: boolean) => void }) {
  const t = useTranslations("nav");
  const tH = useTranslations("header");
  const tEsp = useTranslations("espace");
  const tAuth = useTranslations("auth");
  const router = useRouter();
  const { setTheme, resolvedTheme } = useTheme();
  const { permissions, espaces } = useShell();
  const entrees = toutesLesEntrees(permissions);
  const sections = [...new Set(entrees.map((e) => e.section))];

  useEffect(() => {
    if (!ouverte) return;
    for (const e of toutesLesEntrees(permissions)) router.prefetch(e.href);
  }, [ouverte, permissions, router]);

  const aller = (fn: () => void) => {
    onOuverte(false);
    fn();
  };

  return (
    <CommandDialog open={ouverte} onOpenChange={onOuverte} title={tH("recherche")} description={tH("rechercheAide")}>
      <Command>
      <CommandInput placeholder={tH("rechercheAide")} />
      <CommandList>
        <CommandEmpty>{tH("aucunResultat")}</CommandEmpty>
        {sections.map((s) => (
          <CommandGroup key={s} heading={t(s)}>
            {entrees
              .filter((e) => e.section === s)
              .map((e) => (
                <CommandItem
                  key={`${s}-${e.href}`}
                  value={`${t(s)} ${t(e.cle)}`}
                  onSelect={() => aller(() => router.push(e.href))}
                >
                  <e.icon className="size-4" />
                  {t(e.cle)}
                </CommandItem>
              ))}
          </CommandGroup>
        ))}
        <CommandSeparator />
        <CommandGroup heading={tH("profil")}>
          {espaces.length > 1 && (
            <CommandItem onSelect={() => aller(() => router.push("/espace"))}>
              <ArrowLeftRight className="size-4" /> {tEsp("changer")}
            </CommandItem>
          )}
          <CommandItem onSelect={() => aller(() => setTheme(resolvedTheme === "dark" ? "light" : "dark"))}>
            {resolvedTheme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            {resolvedTheme === "dark" ? tH("clair") : tH("sombre")}
          </CommandItem>
          <CommandItem onSelect={() => aller(() => void deconnexionAction())}>
            <LogOut className="size-4" /> {tAuth("deconnexion")}
          </CommandItem>
        </CommandGroup>
      </CommandList>
      </Command>
    </CommandDialog>
  );
}
