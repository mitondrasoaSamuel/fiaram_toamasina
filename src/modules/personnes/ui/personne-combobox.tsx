"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronsUpDown, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useTErreur } from "@/components/form/field";
import { cn } from "@/lib/utils";
import { formaterTelephone } from "@/modules/auth/identifiant";
import { creerPersonneRapideAction, rechercherPersonnesAction } from "../actions";

export type PersonneChoisie = { id: string; nom: string } | null;
type Resultat = { id: string; nom: string; telephone: string | null };

/**
 * Choix d'une personne avec recherche côté serveur et création rapide
 * (nom seul) sans quitter le formulaire.
 */
export function PersonneCombobox({
  id,
  valeur,
  onChange,
  peutCreer,
  libelleVide,
  className,
}: {
  id?: string;
  valeur: PersonneChoisie;
  onChange: (p: PersonneChoisie) => void;
  peutCreer: boolean;
  libelleVide?: string;
  className?: string;
}) {
  const t = useTranslations("personneChoix");
  const tErr = useTErreur();
  const [ouvert, setOuvert] = useState(false);
  const [q, setQ] = useState("");
  const [resultats, setResultats] = useState<Resultat[]>([]);
  const [charge, setCharge] = useState(false);
  const [creation, setCreation] = useState(false);
  const requete = useRef(0);

  useEffect(() => {
    if (!ouvert) return;
    const n = ++requete.current;
    const minuteur = setTimeout(async () => {
      setCharge(true);
      const r = await rechercherPersonnesAction({ q });
      if (n !== requete.current) return;
      setCharge(false);
      setResultats(r.ok ? r.data : []);
    }, 200);
    return () => clearTimeout(minuteur);
  }, [q, ouvert]);

  const creer = async () => {
    setCreation(true);
    const r = await creerPersonneRapideAction({ nom: q.trim(), telephone: null });
    setCreation(false);
    if (!r.ok) return void toast.error(tErr(r.fieldErrors?.nom?.[0] ?? r.error));
    toast.success(t("cree"));
    onChange({ id: r.data.id, nom: r.data.nom });
    setOuvert(false);
    setQ("");
  };

  return (
    <div className={cn("flex gap-1", className)}>
      <Popover open={ouvert} onOpenChange={setOuvert}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={ouvert}
            className={cn("bg-card h-9 min-w-0 flex-1 justify-between font-normal", !valeur && "text-muted-foreground")}
          >
            <span className="truncate">{valeur?.nom ?? libelleVide ?? t("choisir")}</span>
            <ChevronsUpDown className="size-4 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput placeholder={t("rechercher")} value={q} onValueChange={setQ} maxLength={100} />
            <CommandList>
              {charge ? (
                <div className="text-muted-foreground flex justify-center py-4">
                  <Loader2 className="size-4 animate-spin" />
                </div>
              ) : (
                <CommandEmpty>{t("aucune")}</CommandEmpty>
              )}
              {!charge && resultats.length ? (
                <CommandGroup>
                  {resultats.map((p) => (
                    <CommandItem
                      key={p.id}
                      value={p.id}
                      onSelect={() => {
                        onChange({ id: p.id, nom: p.nom });
                        setOuvert(false);
                        setQ("");
                      }}
                    >
                      <Check className={cn("size-4", valeur?.id === p.id ? "opacity-100" : "opacity-0")} />
                      <span className="min-w-0 flex-1 truncate">{p.nom}</span>
                      {p.telephone ? (
                        <span className="text-muted-foreground tabular text-xs">{formaterTelephone(p.telephone)}</span>
                      ) : null}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}
              {peutCreer && q.trim().length >= 2 && !charge ? (
                <CommandGroup>
                  <CommandItem value="__creer__" onSelect={() => void creer()} disabled={creation}>
                    {creation ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
                    {t("creer", { nom: q.trim() })}
                  </CommandItem>
                </CommandGroup>
              ) : null}

            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {valeur ? (
        <Button type="button" variant="ghost" size="icon" aria-label={t("retirer")} onClick={() => onChange(null)}>
          <X className="size-4" />
        </Button>
      ) : null}
    </div>
  );
}
