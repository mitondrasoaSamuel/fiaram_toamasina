"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Combobox } from "@/components/ui-kit/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const TOUS = "__tous__";

/** Filtre en liste déroulante, synchronisé avec un paramètre d'URL. */
export function FiltreSelect({
  cle,
  label,
  options,
  libelleTous,
  defaut,
  recherche,
}: {
  cle: string;
  label: string;
  options: { value: string; label: string }[];
  libelleTous?: string;
  defaut?: string;
  /** Liste longue : ajoute un champ de recherche. */
  recherche?: boolean;
}) {
  const router = useRouter();
  const chemin = usePathname();
  const sp = useSearchParams();
  const [, demarrer] = useTransition();
  const valeur = sp.get(cle) ?? defaut ?? TOUS;

  const choisir = (v: string) => {
    const p = new URLSearchParams(sp.toString());
    if (v === TOUS || v === defaut) p.delete(cle);
    else p.set(cle, v);
    p.delete("page");
    demarrer(() => router.replace(`${chemin}?${p.toString()}`, { scroll: false }));
  };

  if (recherche) {
    return (
      <Combobox
        aria-label={label}
        className="sm:w-52"
        valeur={valeur}
        onChange={choisir}
        options={libelleTous ? [{ value: TOUS, label: libelleTous }, ...options] : options}
      />
    );
  }

  return (
    <Select value={valeur} onValueChange={choisir}>
      <SelectTrigger className="bg-card h-9 w-full sm:w-48" aria-label={label}>
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        {libelleTous ? <SelectItem value={TOUS}>{libelleTous}</SelectItem> : null}
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
