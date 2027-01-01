"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type OptionCombobox = { value: string; label: string; detail?: string };

const normaliser = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/** Liste déroulante avec recherche (insensible aux accents). */
export function Combobox({
  id,
  options,
  valeur,
  onChange,
  className,
  "aria-label": ariaLabel,
}: {
  id?: string;
  options: OptionCombobox[];
  valeur: string;
  onChange: (v: string) => void;
  className?: string;
  "aria-label"?: string;
}) {
  const t = useTranslations("common");
  const [ouvert, setOuvert] = useState(false);
  const [q, setQ] = useState("");
  const nq = normaliser(q);
  const filtrees = nq ? options.filter((o) => normaliser(o.label).includes(nq)) : options;
  const choisie = options.find((o) => o.value === valeur);

  return (
    // « modal » : la liste reste défilable à la molette, même dans une fenêtre.
    <Popover
      modal
      open={ouvert}
      onOpenChange={(o) => {
        setOuvert(o);
        if (!o) setQ("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={ouvert}
          aria-label={ariaLabel}
          className={cn("bg-card h-9 w-full justify-between font-normal", className)}
        >
          <span className="truncate">{choisie?.label}</span>
          <ChevronsUpDown className="size-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-56 p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder={t("search")} value={q} onValueChange={setQ} maxLength={100} />
          <CommandList>
            <CommandEmpty>{t("aucunResultat")}</CommandEmpty>
            {filtrees.map((o) => (
              <CommandItem
                key={o.value}
                value={o.value}
                onSelect={() => {
                  onChange(o.value);
                  setOuvert(false);
                  setQ("");
                }}
              >
                <Check className={cn("size-4", o.value === valeur ? "opacity-100" : "opacity-0")} />
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {o.detail ? <span className="text-muted-foreground tabular text-xs">{o.detail}</span> : null}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
