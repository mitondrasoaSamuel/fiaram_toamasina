"use client";

import { createContext, use, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import type { Marque } from "@/modules/administration/parametres/service";
import type { Espace, Permission } from "@/modules/auth/permissions";
import { espaceDuChemin, sectionsPour } from "./nav";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { CommandPalette } from "./command-palette";

export type ShellUtilisateur = { nom: string; roles: Role[]; contact: string; photo: string | null };

type ShellCtx = {
  utilisateur: ShellUtilisateur;
  permissions: ReadonlySet<Permission>;
  espaces: Espace[];
  espace: Espace | null;
  marque: Marque;
};

const Ctx = createContext<ShellCtx | null>(null);

export function useShell() {
  const c = use(Ctx);
  if (!c) throw new Error("useShell hors de AppShell");
  return c;
}

function ecrireCookie(nom: string, valeur: string) {
  document.cookie = `${nom}=${valeur}; path=/; max-age=31536000; samesite=lax`;
}

export function AppShell({
  utilisateur,
  permissions,
  espaces,
  espaceParDefaut,
  replieInitial,
  marque,
  children,
}: {
  utilisateur: ShellUtilisateur;
  permissions: Permission[];
  espaces: Espace[];
  espaceParDefaut: Espace | null;
  replieInitial: boolean;
  marque: Marque;
  children: React.ReactNode;
}) {
  const chemin = usePathname();
  const [replie, setReplie] = useState(replieInitial);
  const [mobileOuvert, setMobileOuvert] = useState(false);
  const [paletteOuverte, setPaletteOuverte] = useState(false);

  // L'espace courant suit l'URL ; sur les pages communes, on garde le dernier choisi.
  const espaceUrl = espaceDuChemin(chemin);
  const [dernierEspace, setDernierEspace] = useState(espaceParDefaut);
  if (espaceUrl && espaceUrl !== dernierEspace) setDernierEspace(espaceUrl);
  const espace = espaceUrl ?? dernierEspace;
  useEffect(() => {
    if (espaceUrl) ecrireCookie("espace", espaceUrl);
  }, [espaceUrl]);

  // Fermer le menu mobile à chaque navigation.
  const [cheminPrecedent, setCheminPrecedent] = useState(chemin);
  if (chemin !== cheminPrecedent) {
    setCheminPrecedent(chemin);
    setMobileOuvert(false);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOuverte((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const perms = useMemo(() => new Set(permissions), [permissions]);
  const sections = useMemo(() => sectionsPour(espace, perms), [espace, perms]);
  const ctx = useMemo(
    () => ({ utilisateur, permissions: perms, espaces, espace, marque }),
    [utilisateur, perms, espaces, espace, marque],
  );

  const basculer = () =>
    setReplie((r) => {
      ecrireCookie("menu_replie", r ? "0" : "1");
      return !r;
    });

  return (
    <Ctx value={ctx}>
      <a
        href="#contenu"
        className="bg-brand text-primary-foreground sr-only z-50 rounded-md px-3 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Aller au contenu
      </a>
      <div className="flex min-h-dvh">
        <Sidebar
          sections={sections}
          replie={replie}
          onBasculer={basculer}
          mobileOuvert={mobileOuvert}
          onMobileOuvert={setMobileOuvert}
        />
        <div className="flex min-w-0 flex-1 flex-col px-2 pb-2 sm:px-3 sm:pb-3 lg:pl-0">
          <Topbar onMenu={() => setMobileOuvert(true)} onRecherche={() => setPaletteOuverte(true)} />
          <main
            id="contenu"
            tabIndex={-1}
            className="bg-card shadow-panel min-h-0 flex-1 rounded-2xl outline-none"
          >
            {children}
          </main>
        </div>
      </div>
      <CommandPalette ouverte={paletteOuverte} onOuverte={setPaletteOuverte} />
    </Ctx>
  );
}
