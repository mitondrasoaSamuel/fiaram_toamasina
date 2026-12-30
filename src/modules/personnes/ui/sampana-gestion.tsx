"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, Loader2, Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useTErreur } from "@/components/form/field";
import { cn } from "@/lib/utils";
import { basculerSampanaAction, creerSampanaAction, renommerSampanaAction } from "../actions";

type S = { id: number; libelle: string; actif: boolean; membres: number };

export function SampanaGestion({ sampana }: { sampana: S[] }) {
  const t = useTranslations("sampana");
  const tErr = useTErreur();
  const router = useRouter();
  const [nouveau, setNouveau] = useState("");
  const [enCours, demarrer] = useTransition();

  const ajouter = () =>
    demarrer(async () => {
      const r = await creerSampanaAction({ libelle: nouveau });
      if (!r.ok) return void toast.error(tErr(r.fieldErrors?.libelle?.[0] ?? r.error));
      toast.success(t("cree"));
      setNouveau("");
      router.refresh();
    });

  return (
    <div className="grid max-w-2xl gap-5">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          ajouter();
        }}
      >
        <Input value={nouveau} onChange={(e) => setNouveau(e.target.value)} placeholder={t("nouveau")} aria-label={t("nouveau")} maxLength={80} />
        <Button type="submit" disabled={enCours || nouveau.trim().length < 2}>
          {enCours ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          {t("nouveau")}
        </Button>
      </form>
      <ul className="bg-muted/50 divide-y divide-background rounded-xl">
        {sampana.map((s) => (
          <Ligne key={s.id} s={s} />
        ))}
      </ul>
    </div>
  );
}

function Ligne({ s }: { s: S }) {
  const t = useTranslations("sampana");
  const tc = useTranslations("common");
  const tErr = useTErreur();
  const router = useRouter();
  const [edition, setEdition] = useState(false);
  const [libelle, setLibelle] = useState(s.libelle);
  const [enCours, demarrer] = useTransition();

  return (
    <li className="flex items-center gap-3 px-4 py-3">
      {edition ? (
        <form
          className="flex flex-1 items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            demarrer(async () => {
              const r = await renommerSampanaAction({ id: s.id, libelle });
              if (!r.ok) return void toast.error(tErr(r.fieldErrors?.libelle?.[0] ?? r.error));
              toast.success(t("renomme"));
              setEdition(false);
              router.refresh();
            });
          }}
        >
          <Input value={libelle} onChange={(e) => setLibelle(e.target.value)} autoFocus aria-label={t("libelle")} maxLength={80} className="h-8" />
          <Button type="submit" size="icon" variant="ghost" aria-label={tc("save")} disabled={enCours}>
            <Check className="size-4" />
          </Button>
          <Button type="button" size="icon" variant="ghost" aria-label={tc("cancel")} onClick={() => { setEdition(false); setLibelle(s.libelle); }}>
            <X className="size-4" />
          </Button>
        </form>
      ) : (
        <div className="min-w-0 flex-1">
          <p className={cn("truncate text-sm font-medium", !s.actif && "text-muted-foreground line-through")}>{s.libelle}</p>
          <p className="text-muted-foreground text-[13px]">{t("membres", { n: s.membres })}</p>
        </div>
      )}
      {!edition ? (
        <Button size="icon" variant="ghost" aria-label={`${t("renommer")} ${s.libelle}`} onClick={() => setEdition(true)}>
          <Pencil className="size-4" />
        </Button>
      ) : null}
      <label className="text-muted-foreground flex items-center gap-2 text-[13px]">
        <span className="hidden w-20 text-right sm:inline">{s.actif ? t("actif") : t("inactif")}</span>
        <Switch
          checked={s.actif}
          disabled={enCours}
          aria-label={`${s.libelle} : ${s.actif ? t("actif") : t("inactif")}`}
          onCheckedChange={(actif) =>
            demarrer(async () => {
              const r = await basculerSampanaAction({ id: s.id, actif });
              if (!r.ok) return void toast.error(tErr(r.error));
              router.refresh();
            })
          }
        />
      </label>
    </li>
  );
}
