"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

/** Champ de recherche synchronisé avec l'URL (?q=…), avec délai de frappe. */
export function SearchInput({
  placeholder,
  cle = "q",
  className,
}: {
  placeholder: string;
  cle?: string;
  className?: string;
}) {
  const router = useRouter();
  const chemin = usePathname();
  const sp = useSearchParams();
  const [valeur, setValeur] = useState(sp.get(cle) ?? "");
  const [enCours, demarrer] = useTransition();
  const minuteur = useRef<ReturnType<typeof setTimeout>>(undefined);

  const appliquer = (v: string) => {
    const p = new URLSearchParams(sp.toString());
    if (v.trim()) p.set(cle, v.trim());
    else p.delete(cle);
    p.delete("page");
    demarrer(() => router.replace(`${chemin}?${p.toString()}`, { scroll: false }));
  };

  useEffect(() => () => clearTimeout(minuteur.current), []);

  return (
    <div className={cn("relative w-full sm:w-72", className)}>
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
      <input
        type="search"
        value={valeur}
        onChange={(e) => {
          setValeur(e.target.value);
          clearTimeout(minuteur.current);
          minuteur.current = setTimeout(() => appliquer(e.target.value), 300);
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        className="bg-card border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-lg border pr-9 pl-9 text-sm outline-none focus-visible:ring-3 [&::-webkit-search-cancel-button]:hidden"
      />
      {enCours ? (
        <Loader2 className="text-muted-foreground absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin" />
      ) : valeur ? (
        <button
          type="button"
          aria-label="Effacer"
          onClick={() => {
            setValeur("");
            appliquer("");
          }}
          className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2"
        >
          <X className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
