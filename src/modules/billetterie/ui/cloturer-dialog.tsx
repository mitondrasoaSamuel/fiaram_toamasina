"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Archive, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, sansErreur, useTErreur } from "@/components/form/field";
import { SignaturePad } from "@/components/ui-kit/signature-pad";
import { archiverEvenementAction } from "../actions";

export function CloturerDialog({
  id,
  montantTexte,
  nb,
  nomSuggere,
}: {
  id: string;
  montantTexte: string;
  nb: number;
  nomSuggere: string;
}) {
  const t = useTranslations("evenements");
  const tCaisse = useTranslations("caisse");
  const tc = useTranslations("common");
  const tErr = useTErreur();
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [nom, setNom] = useState(nomSuggere);
  const [remarque, setRemarque] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [cle, setCle] = useState(0);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [enCours, demarrer] = useTransition();

  const fermer = (o: boolean) => {
    setOuvert(o);
    if (!o) {
      setNom(nomSuggere);
      setRemarque("");
      setSignature(null);
      setCle((k) => k + 1);
      setErreurs({});
    }
  };

  return (
    <Dialog open={ouvert} onOpenChange={fermer}>
      <DialogTrigger asChild>
        <Button variant="ghost">
          <Archive />
          {t("archiver")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("archiver")}</DialogTitle>
          <DialogDescription>{nb > 0 ? t("archiverTexteVersement", { montant: montantTexte, n: nb }) : t("archiverTexte")}</DialogDescription>
        </DialogHeader>
        <form
          id="form-cloture"
          className="grid gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            demarrer(async () => {
              const r = await archiverEvenementAction({ id, archive: true, nom, remarque, signature });
              if (!r.ok) {
                const fe: Record<string, string> = {};
                for (const [k, v] of Object.entries(r.fieldErrors ?? {})) if (v[0]) fe[k] = v[0];
                setErreurs(fe);
                return void toast.error(tErr(r.error, r.params));
              }
              toast.success(r.data ? t("archiveVerseOk", { numero: r.data.numero }) : t("archiveOk"));
              fermer(false);
              router.refresh();
            });
          }}
        >
          <Field label={t("clotureNom")} error={erreurs.nom}>
            {(p) => (
              <Input
                {...p}
                value={nom}
                maxLength={160}
                onChange={(e) => {
                  setNom(e.target.value);
                  setErreurs((err) => sansErreur(err, "nom"));
                }}
              />
            )}
          </Field>
          <Field label={t("clotureRemarque")} error={erreurs.remarque}>
            {(p) => <Textarea {...p} value={remarque} maxLength={500} onChange={(e) => setRemarque(e.target.value)} />}
          </Field>
          <SignaturePad
            key={cle}
            onChange={(v) => {
              setSignature(v);
              setErreurs((err) => sansErreur(err, "signature"));
            }}
            label={t("clotureSignature")}
            libelleEffacer={tCaisse("effacer")}
            invalide={!!erreurs.signature}
          />
          {erreurs.signature ? <p className="text-destructive text-[13px]">{tErr(erreurs.signature)}</p> : null}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => fermer(false)} disabled={enCours}>
            {tc("cancel")}
          </Button>
          <Button type="submit" form="form-cloture" disabled={enCours}>
            {enCours ? <Loader2 className="animate-spin" /> : null}
            {t("archiver")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
