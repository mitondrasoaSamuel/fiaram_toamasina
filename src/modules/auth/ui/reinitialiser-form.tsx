"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, useTErreur } from "@/components/form/field";
import { reinitialiserAction } from "../actions";
import { reinitialiserSchema, type ReinitialiserInput } from "../schemas";
import { RetourConnexion } from "./retour-connexion";

export function ReinitialiserForm({ jeton }: { jeton: string }) {
  const t = useTranslations("auth");
  const tErr = useTErreur();
  const [enCours, demarrer] = useTransition();
  const [fini, setFini] = useState(false);
  const [erreur, setErreur] = useState<string>();
  const form = useForm<ReinitialiserInput>({
    resolver: zodResolver(reinitialiserSchema),
    defaultValues: { jeton, motDePasse: "", confirmation: "" },
  });

  const soumettre = form.handleSubmit((d) =>
    demarrer(async () => {
      const r = await reinitialiserAction(d);
      if (r.ok) setFini(true);
      else setErreur(r.error);
    }),
  );

  if (fini) {
    return (
      <div className="grid gap-5">
        <div className="bg-success-soft text-success flex gap-3 rounded-xl p-4 text-sm">
          <CheckCircle2 className="size-5 shrink-0" />
          <p>{t("reinitOk")}</p>
        </div>
        <RetourConnexion label={t("retourConnexion")} />
      </div>
    );
  }

  const e = form.formState.errors;
  return (
    <form onSubmit={soumettre} noValidate className="grid gap-4">
      {erreur ? (
        <Alert variant="destructive" className="py-2.5">
          <AlertDescription>{tErr(erreur)}</AlertDescription>
        </Alert>
      ) : null}
      <Field label={t("nouveauMotDePasse")} error={e.motDePasse?.message} hint={t("reinitTexte")}>
        {(p) => (
          <Input {...p} {...form.register("motDePasse")} type="password" autoComplete="new-password" autoFocus className="h-11" />
        )}
      </Field>
      <Field label={t("confirmation")} error={e.confirmation?.message}>
        {(p) => (
          <Input {...p} {...form.register("confirmation")} type="password" autoComplete="new-password" className="h-11" />
        )}
      </Field>
      <Button type="submit" size="lg" className="h-11 w-full" disabled={enCours}>
        {enCours ? <Loader2 className="size-4 animate-spin" /> : null}
        {t("valider")}
      </Button>
    </form>
  );
}
