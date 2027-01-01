"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArchiveRestore, Landmark, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MontantInput } from "@/components/ui-kit/montant-input";
import { Field, sansErreur, useTErreur } from "@/components/form/field";
import { parseAriary } from "@/lib/money";
import { ajouterTypeAction, archiverEvenementAction } from "../actions";
import { CloturerDialog } from "./cloturer-dialog";
import { VerserDialog } from "./verser-dialog";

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

export function ArchiverEvenement({
  id,
  archive,
  montantTexte = "",
  nb = 0,
  nomSuggere = "",
}: {
  id: string;
  archive: boolean;
  montantTexte?: string;
  nb?: number;
  nomSuggere?: string;
}) {
  const t = useTranslations("evenements");
  const tErr = useTErreur();
  const router = useRouter();
  const executer = async () => {
    const r = await archiverEvenementAction({ id, archive: false });
    if (!r.ok) {
      toast.error(tErr(r.error, r.params));
      return false;
    }
    toast.success(t("restaureOk"));
    router.refresh();
  };
  if (!archive) return <CloturerDialog id={id} montantTexte={montantTexte} nb={nb} nomSuggere={nomSuggere} />;
  return (
    <Button variant="outline" onClick={() => void executer()}>
      <ArchiveRestore />
      {t("restaurer")}
    </Button>
  );
}

/** « Verser en caisse » : un encaissement pour les paiements pas encore versés. */
export function VerserBouton({
  evenementId,
  montant,
  montantTexte,
  nb,
  nomSuggere = "",
}: {
  evenementId: string;
  montant: number;
  montantTexte: string;
  nb: number;
  nomSuggere?: string;
}) {
  const t = useTranslations("evenements");
  if (montant <= 0)
    return (
      <Button variant="outline" disabled>
        <Landmark />
        {t("rienAVerser")}
      </Button>
    );
  return <VerserDialog evenementId={evenementId} montantTexte={montantTexte} nb={nb} nomSuggere={nomSuggere} />;
}

