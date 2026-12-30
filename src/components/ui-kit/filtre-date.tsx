"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Champ date synchronisé avec un paramètre d'URL (AAAA-MM-JJ). */
export function FiltreDate({ cle, label }: { cle: string; label: string }) {
  const router = useRouter();
  const chemin = usePathname();
  const sp = useSearchParams();
  const [, demarrer] = useTransition();
  return (
    <label className="text-muted-foreground flex items-center gap-2 text-sm">
      <span>{label}</span>
      <input
        type="date"
        defaultValue={sp.get(cle) ?? ""}
        onChange={(e) => {
          const p = new URLSearchParams(sp.toString());
          if (e.target.value) p.set(cle, e.target.value);
          else p.delete(cle);
          p.delete("page");
          demarrer(() => router.replace(`${chemin}?${p.toString()}`, { scroll: false }));
        }}
        className="bg-card border-input text-foreground h-9 rounded-lg border px-2.5 text-sm"
      />
    </label>
  );
}
