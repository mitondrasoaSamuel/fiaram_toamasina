"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type ValeurMotif = { motifId: number; motifLibelle?: null } | { motifId?: null; motifLibelle: string } | null;

const normaliser = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/** Liste avec recherche ; taper un libellé inconnu propose de le créer. */
export function MotifCombobox({
  id,
  motifs,
  valeur,
  onChange,
  invalide,
}: {
  id?: string;
  motifs: { id: number; libelle: string }[];
  valeur: ValeurMotif;
  onChange: (v: ValeurMotif) => void;
  invalide?: boolean;
}) {
  const t = useTranslations("antony");
  const [ouvert, setOuvert] = useState(false);
  const [q, setQ] = useState("");

  const libelle = valeur?.motifId ? motifs.find((m) => m.id === valeur.motifId)?.libelle : valeur?.motifLibelle;
  const nq = normaliser(q);
  const filtres = nq ? motifs.filter((m) => normaliser(m.libelle).includes(nq)) : motifs;
  const exact = motifs.some((m) => normaliser(m.libelle) === nq);

  return (
    <Popover open={ouvert} onOpenChange={setOuvert}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={ouvert}
          aria-invalid={invalide}
          className={cn("bg-card h-9 w-full justify-between font-normal", !libelle && "text-muted-foreground")}
        >
          <span className="truncate">{libelle ?? t("rechercher")}</span>
          <ChevronsUpDown className="size-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder={t("rechercher")} value={q} onValueChange={setQ} maxLength={160} />
          <CommandList>
            <CommandEmpty>{t("aucun")}</CommandEmpty>
            {filtres.length ? (
              <CommandGroup>
                {filtres.map((m) => (
                  <CommandItem
                    key={m.id}
                    value={String(m.id)}
                    onSelect={() => {
                      onChange({ motifId: m.id });
                      setOuvert(false);
                      setQ("");
                    }}
                  >
                    <Check className={cn("size-4", valeur?.motifId === m.id ? "opacity-100" : "opacity-0")} />
                    {m.libelle}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {q.trim().length >= 2 && !exact ? (
              <CommandGroup>
                <CommandItem
                  value={`__creer__${q}`}
                  onSelect={() => {
                    onChange({ motifLibelle: q.trim() });
                    setOuvert(false);
                    setQ("");
                  }}
                >
                  <Plus className="size-4" /> {t("creer", { libelle: q.trim() })}
                </CommandItem>
              </CommandGroup>
            ) : null}

          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
