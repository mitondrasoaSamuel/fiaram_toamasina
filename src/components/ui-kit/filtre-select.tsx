"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const TOUS = "__tous__";

/** Filtre en liste déroulante, synchronisé avec un paramètre d'URL. */
export function FiltreSelect({
  cle,
  label,
  options,
  libelleTous,
  defaut,
}: {
  cle: string;
  label: string;
  options: { value: string; label: string }[];
  libelleTous?: string;
  defaut?: string;
}) {
  const router = useRouter();
  const chemin = usePathname();
  const sp = useSearchParams();
  const [, demarrer] = useTransition();
  const valeur = sp.get(cle) ?? defaut ?? TOUS;

  return (
    <Select
      value={valeur}
      onValueChange={(v) => {
        const p = new URLSearchParams(sp.toString());
        if (v === TOUS || v === defaut) p.delete(cle);
        else p.set(cle, v);
        p.delete("page");
        demarrer(() => router.replace(`${chemin}?${p.toString()}`, { scroll: false }));
      }}
    >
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
