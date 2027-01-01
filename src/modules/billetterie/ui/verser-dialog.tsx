"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Landmark, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, sansErreur, useTErreur } from "@/components/form/field";
import { SignaturePad } from "@/components/ui-kit/signature-pad";
import { verserAction } from "../actions";

export function VerserDialog({
  evenementId,
  montantTexte,
  nb,
  nomSuggere,
}: {
  evenementId: string;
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
        <Button>
          <Landmark />
          {t("verser")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("verserTitre", { montant: montantTexte })}</DialogTitle>
          <DialogDescription>{t("verserTexte", { montant: montantTexte, n: nb })}</DialogDescription>
        </DialogHeader>
        <form
          id="form-versement"
          className="grid gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            demarrer(async () => {
              const r = await verserAction({ evenementId, nom, remarque, signature });
              if (!r.ok) {
                const fe: Record<string, string> = {};
                for (const [k, v] of Object.entries(r.fieldErrors ?? {})) if (v[0]) fe[k] = v[0];
                setErreurs(fe);
                return void toast.error(tErr(r.error, r.params));
              }
              toast.success(t("verseOk", { numero: r.data.numero }));
              fermer(false);
              router.refresh();
            });
          }}
        >
          <Field label={t("verserNom")} error={erreurs.nom}>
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
          <Button type="submit" form="form-versement" disabled={enCours}>
            {enCours ? <Loader2 className="animate-spin" /> : null}
            {t("verser")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
