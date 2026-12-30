"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PersonneCombobox } from "@/modules/personnes/ui/personne-combobox";

/** Filtre « personne » synchronisé avec ?personne=<id>. */
export function FiltrePersonne({ actuelle, libelleVide }: { actuelle: { id: string; nom: string } | null; libelleVide: string }) {
  const router = useRouter();
  const chemin = usePathname();
  const sp = useSearchParams();
  const [, demarrer] = useTransition();
  return (
    <PersonneCombobox
      className="w-full sm:w-56"
      valeur={actuelle}
      libelleVide={libelleVide}
      peutCreer={false}
      onChange={(p) => {
        const u = new URLSearchParams(sp.toString());
        if (p) u.set("personne", p.id);
        else u.delete("personne");
        u.delete("page");
        demarrer(() => router.replace(`${chemin}?${u.toString()}`, { scroll: false }));
      }}
    />
  );
}
