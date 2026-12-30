"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Ban, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Field, useTErreur } from "@/components/form/field";
import { annulerOperationAction } from "../actions";

export function AnnulerOperation({ id, numero }: { id: string; numero: number }) {
  const t = useTranslations("caisse");
  const tc = useTranslations("common");
  const tErr = useTErreur();
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [motif, setMotif] = useState("");
  const [erreur, setErreur] = useState<string>();
  const [enCours, demarrer] = useTransition();

  return (
    <Dialog
      open={ouvert}
      onOpenChange={(o) => {
        setOuvert(o);
        setMotif("");
        setErreur(undefined);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`${t("annuler")} n° ${numero}`} title={t("annuler")}>
          <Ban className="size-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("annulerTitre", { numero })}</DialogTitle>
          <DialogDescription>{t("annulerTexte")}</DialogDescription>
        </DialogHeader>
        <form
          id={`annuler-${id}`}
          onSubmit={(e) => {
            e.preventDefault();
            demarrer(async () => {
              const r = await annulerOperationAction({ id, motif });
              if (!r.ok) {
                const code = r.fieldErrors?.motif?.[0] ?? r.error;
                setErreur(code);
                return void toast.error(tErr(code));
              }
              toast.success(t("annuleeOk"));
              setOuvert(false);
              router.refresh();
            });
          }}
        >
          <Field label={t("motifAnnulation")} error={erreur}>
            {(p) => <Textarea {...p} rows={2} maxLength={300} value={motif} onChange={(e) => setMotif(e.target.value)} autoFocus />}
          </Field>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOuvert(false)}>
            {tc("close")}
          </Button>
          <Button type="submit" form={`annuler-${id}`} variant="destructive" disabled={enCours}>
            {enCours ? <Loader2 className="size-4 animate-spin" /> : null}
            {t("confirmerAnnulation")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
