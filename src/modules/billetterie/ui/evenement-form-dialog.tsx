"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, sansErreur, useTErreur } from "@/components/form/field";
import { MontantInput } from "@/components/ui-kit/montant-input";
import { parseAriary } from "@/lib/money";
import { creerEvenementAction, modifierEvenementAction } from "../actions";

type Ligne = { cle: number; libelle: string; prix: string; quantite: string };
const vide = (cle: number): Ligne => ({ cle, libelle: "", prix: "", quantite: "" });

/** Création d'un événement avec ses types, ou modification du libellé et de la date. */
export function EvenementFormDialog({
  evenement,
}: {
  evenement?: { id: string; libelle: string; date: string };
}) {
  const t = useTranslations("evenements");
  const tc = useTranslations("common");
  const tErr = useTErreur();
  const router = useRouter();
  const modif = !!evenement;
  const [ouvert, setOuvert] = useState(false);
  const [libelle, setLibelle] = useState(evenement?.libelle ?? "");
  const [date, setDate] = useState(evenement?.date ?? "");
  const [types, setTypes] = useState<Ligne[]>([vide(0)]);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [erreurGenerale, setErreurGenerale] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  const total = types.reduce((s, l) => s + (Number(l.quantite) > 0 ? Math.floor(Number(l.quantite)) : 0), 0);
  // Numérotation affichée en direct : chaque type continue après le précédent.
  const quantites = types.map((l) => Math.max(0, Math.floor(Number(l.quantite) || 0)));
  const bornes = quantites.map((q, i) => {
    const debut = 1 + quantites.slice(0, i).reduce((s, x) => s + x, 0);
    return q > 0 ? { debut, fin: debut + q - 1 } : null;
  });

  /** Dès qu'on corrige un champ, son message d'erreur disparaît. */
  const corriger = (champ: string) => {
    setErreurs((e) => sansErreur(e, champ));
    setErreurGenerale(null);
  };
  const modifierLigne = (cle: number, champ: "libelle" | "prix" | "quantite", valeur: string, i: number) => {
    setTypes((ts) => ts.map((x) => (x.cle === cle ? { ...x, [champ]: valeur } : x)));
    corriger(`types.${i}.${champ}`);
  };

  const reinitialiser = () => {
    setLibelle(evenement?.libelle ?? "");
    setDate(evenement?.date ?? "");
    setTypes([vide(0)]);
    setErreurs({});
    setErreurGenerale(null);
  };

  const soumettre = (e: React.FormEvent) => {
    e.preventDefault();
    demarrer(async () => {
      const r = modif
        ? await modifierEvenementAction({ id: evenement.id, libelle, date })
        : await creerEvenementAction({
            libelle,
            date,
            types: types.map((l) => ({ libelle: l.libelle, prix: parseAriary(l.prix) ?? l.prix, quantite: l.quantite })),
          });
      if (!r.ok) {
        const fe: Record<string, string> = {};
        for (const [k, v] of Object.entries(r.fieldErrors ?? {})) if (v[0]) fe[k] = v[0];
        setErreurs(fe);
        const general = Object.keys(fe).length === 0 ? r.error : (fe.types ?? null);
        setErreurGenerale(general ? tErr(general, r.params) ?? null : null);
        return void toast.error(tErr(r.error, r.params));
      }
      toast.success(modif ? t("modifie") : t("cree"));
      setOuvert(false);
      if (!modif && r.data && "id" in r.data) router.push(`/billetterie/evenements/${r.data.id}`);
      else router.refresh();
    });
  };

  return (
    <Dialog
      open={ouvert}
      onOpenChange={(o) => {
        setOuvert(o);
        if (o) reinitialiser();
      }}
    >
      <DialogTrigger asChild>
        {modif ? (
          <Button variant="outline">
            <Pencil />
            {tc("edit")}
          </Button>
        ) : (
          <Button>
            <Plus />
            {t("nouveau")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{modif ? t("modifierTitre") : t("nouveau")}</DialogTitle>
          {!modif ? <DialogDescription>{t("description")}</DialogDescription> : null}
        </DialogHeader>
        <form id="form-evenement" onSubmit={soumettre} className="grid gap-4" noValidate>
          {erreurGenerale ? (
            <p role="alert" className="bg-danger-soft text-destructive rounded-lg px-3 py-2 text-sm">
              {erreurGenerale}
            </p>
          ) : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
            <Field label={t("libelle")} error={erreurs.libelle}>
              {(p) => <Input {...p} value={libelle} onChange={(e) => {
                setLibelle(e.target.value);
                corriger("libelle");
              }} maxLength={160} autoComplete="off" required />}
            </Field>
            <Field label={t("date")} error={erreurs.date}>
              {(p) => <Input {...p} type="date" value={date} onChange={(e) => {
                setDate(e.target.value);
                corriger("date");
              }} required />}
            </Field>
          </div>

          {!modif ? (
            <fieldset className="grid gap-2">
              <legend className="mb-1.5 text-[13px] font-medium">{t("types")}</legend>
              {types.map((l, i) => {
                const err = (k: string) => erreurs[`types.${i}.${k}`];
                const b = bornes[i];
                return (
                  <div key={l.cle} className="bg-muted/60 grid grid-cols-1 gap-2 rounded-xl p-3 sm:grid-cols-[minmax(0,1fr)_8rem_6rem_auto] sm:items-start">
                    <Field label={t("typeLibelle")} error={err("libelle")}>
                      {(p) => (
                        <Input
                          {...p}
                          className="bg-card"
                          value={l.libelle}
                          maxLength={80}
                          onChange={(e) => modifierLigne(l.cle, "libelle", e.target.value, i)}
                        />
                      )}
                    </Field>
                    <Field label={t("prix")} error={err("prix")}>
                      {(p) => (
                        <MontantInput
                          {...p}
                          className="[&_input]:bg-card"
                          value={l.prix}
                          onChange={(v) => modifierLigne(l.cle, "prix", v, i)}
                        />
                      )}
                    </Field>
                    <Field label={t("quantite")} error={err("quantite")}>
                      {(p) => (
                        <Input
                          {...p}
                          className="bg-card tabular text-right"
                          inputMode="numeric"
                          value={l.quantite}
                          onChange={(e) => modifierLigne(l.cle, "quantite", e.target.value, i)}
                        />
                      )}
                    </Field>
                    <div className="flex justify-end sm:mt-6 sm:block">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={types.length === 1}
                        aria-label={t("retirerType")}
                        title={t("retirerType")}
                        onClick={() => setTypes((ts) => ts.filter((x) => x.cle !== l.cle))}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                    {b ? (
                      <p className="text-muted-foreground tabular col-span-full -mt-1 text-xs">
                        {t("numeros", { debut: b.debut, fin: b.fin })}
                      </p>
                    ) : null}
                  </div>
                );
              })}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setTypes((ts) => [...ts, vide(Math.max(...ts.map((x) => x.cle)) + 1)])}
                  disabled={types.length >= 20}
                >
                  <Plus />
                  {t("ajouterType")}
                </Button>
                {total > 0 ? <span className="text-muted-foreground tabular text-sm">{t("totalBillets", { n: total })}</span> : null}
              </div>
            </fieldset>
          ) : null}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOuvert(false)} disabled={enCours}>
            {tc("cancel")}
          </Button>
          <Button type="submit" form="form-evenement" disabled={enCours}>
            {enCours ? <Loader2 className="animate-spin" /> : null}
            {modif ? tc("save") : tc("create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
