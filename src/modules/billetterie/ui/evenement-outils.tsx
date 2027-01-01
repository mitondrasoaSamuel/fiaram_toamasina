"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Archive, ArchiveRestore, Landmark, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Confirmation } from "@/components/ui-kit/confirmation";
import { MontantInput } from "@/components/ui-kit/montant-input";
import { Field, sansErreur, useTErreur } from "@/components/form/field";
import { parseAriary } from "@/lib/money";
import { ajouterTypeAction, archiverEvenementAction, verserAction } from "../actions";

/** Ajoute un lot de billets : ses numéros suivent le dernier numéro existant. */
export function AjouterTypeDialog({ evenementId, prochainNumero }: { evenementId: string; prochainNumero: number }) {
  const t = useTranslations("evenements");
  const tc = useTranslations("common");
  const tErr = useTErreur();
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [libelle, setLibelle] = useState("");
  const [prix, setPrix] = useState("");
  const [quantite, setQuantite] = useState("");
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [enCours, demarrer] = useTransition();

  return (
    <Dialog
      open={ouvert}
      onOpenChange={(o) => {
        setOuvert(o);
        setLibelle("");
        setPrix("");
        setQuantite("");
        setErreurs({});
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Plus />
          {t("ajouterTypeTitre")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("ajouterTypeTitre")}</DialogTitle>
          <DialogDescription>{t("ajouterTypeTexte", { debut: prochainNumero })}</DialogDescription>
        </DialogHeader>
        <form
          id="form-type"
          className="grid gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            demarrer(async () => {
              const r = await ajouterTypeAction({ evenementId, libelle, prix: parseAriary(prix) ?? prix, quantite });
              if (!r.ok) {
                const fe: Record<string, string> = {};
                for (const [k, v] of Object.entries(r.fieldErrors ?? {})) if (v[0]) fe[k] = v[0];
                setErreurs(fe);
                return void toast.error(tErr(r.error, r.params));
              }
              toast.success(t("typeAjoute"));
              setOuvert(false);
              router.refresh();
            });
          }}
        >
          <Field label={t("typeLibelle")} error={erreurs.libelle}>
            {(p) => <Input {...p} value={libelle} onChange={(e) => { setLibelle(e.target.value); setErreurs((err) => sansErreur(err, "libelle")); }} maxLength={80} />}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("prix")} error={erreurs.prix}>
              {(p) => <MontantInput {...p} value={prix} onChange={(v) => { setPrix(v); setErreurs((err) => sansErreur(err, "prix")); }} />}
            </Field>
            <Field label={t("quantite")} error={erreurs.quantite}>
              {(p) => (
                <Input {...p} className="tabular text-right" inputMode="numeric" value={quantite} onChange={(e) => { setQuantite(e.target.value); setErreurs((err) => sansErreur(err, "quantite")); }} />
              )}
            </Field>
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOuvert(false)} disabled={enCours}>
            {tc("cancel")}
          </Button>
          <Button type="submit" form="form-type" disabled={enCours}>
            {enCours ? <Loader2 className="animate-spin" /> : null}
            {tc("add")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ArchiverEvenement({ id, archive }: { id: string; archive: boolean }) {
  const t = useTranslations("evenements");
  const tErr = useTErreur();
  const router = useRouter();
  const executer = async () => {
    const r = await archiverEvenementAction({ id, archive: !archive });
    if (!r.ok) {
      toast.error(tErr(r.error, r.params));
      return false;
    }
    toast.success(archive ? t("restaureOk") : t("archiveOk"));
    router.refresh();
  };
  if (archive)
    return (
      <Button variant="outline" onClick={() => void executer()}>
        <ArchiveRestore />
        {t("restaurer")}
      </Button>
    );
  return (
    <Confirmation
      declencheur={
        <Button variant="ghost">
          <Archive />
          {t("archiver")}
        </Button>
      }
      titre={t("archiver")}
      description={t("archiverTexte")}
      libelleConfirmer={t("archiver")}
      onConfirmer={executer}
    />
  );
}

/** « Verser en caisse » : un encaissement pour les paiements pas encore versés. */
export function VerserBouton({ evenementId, montant, montantTexte, nb }: { evenementId: string; montant: number; montantTexte: string; nb: number }) {
  const t = useTranslations("evenements");
  const tErr = useTErreur();
  const router = useRouter();
  if (montant <= 0)
    return (
      <Button variant="outline" disabled>
        <Landmark />
        {t("rienAVerser")}
      </Button>
    );
  return (
    <Confirmation
      declencheur={
        <Button>
          <Landmark />
          {t("verser")}
        </Button>
      }
      titre={t("verserTitre", { montant: montantTexte })}
      description={t("verserTexte", { montant: montantTexte, n: nb })}
      libelleConfirmer={t("verser")}
      onConfirmer={async () => {
        const r = await verserAction({ evenementId });
        if (!r.ok) {
          toast.error(tErr(r.error, r.params));
          router.refresh();
          return false;
        }
        toast.success(t("verseOk", { numero: r.data.numero }));
        router.refresh();
      }}
    />
  );
}

