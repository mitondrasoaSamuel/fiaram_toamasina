"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, useTErreur } from "@/components/form/field";
import { connexionAction } from "../actions";
import { connexionSchema, type ConnexionInput } from "../schemas";

export function ConnexionForm() {
  const t = useTranslations("auth");
  const tErr = useTErreur();
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string>();
  const [voir, setVoir] = useState(false);
  const form = useForm<ConnexionInput>({
    resolver: zodResolver(connexionSchema),
    defaultValues: { identifiant: "", motDePasse: "" },
  });

  const soumettre = form.handleSubmit((d) => {
    setErreur(undefined);
    demarrer(async () => {
      const r = await connexionAction(d);
      if (!r.ok) {
        setErreur(r.error);
        form.setValue("motDePasse", "");
        form.setFocus("motDePasse");
        return;
      }
      router.replace(r.data.destination);
      router.refresh();
    });
  });

  const e = form.formState.errors;
  return (
    <form onSubmit={soumettre} noValidate className="grid gap-4">
      {erreur ? (
        <Alert variant="destructive" className="py-2.5">
          <AlertDescription>{tErr(erreur)}</AlertDescription>
        </Alert>
      ) : null}

      <Field label={t("identifiant")} error={e.identifiant?.message}>
        {(p) => (
          <Input
            {...p}
            {...form.register("identifiant")}
            autoComplete="username"
            inputMode="email"
            autoFocus
            placeholder={t("identifiantPlaceholder")}
            className="h-11"
          />
        )}
      </Field>

      <Field label={t("motDePasse")} error={e.motDePasse?.message}>
        {(p) => (
          <div className="relative">
            <Input
              {...p}
              {...form.register("motDePasse")}
              type={voir ? "text" : "password"}
              autoComplete="current-password"
              className="h-11 pr-11"
            />
            <button
              type="button"
              onClick={() => setVoir((v) => !v)}
              className="text-muted-foreground hover:text-foreground absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-md"
              aria-label={voir ? t("masquer") : t("afficher")}
            >
              {voir ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        )}
      </Field>

      <Button type="submit" size="lg" className="h-11 w-full text-[15px]" disabled={enCours}>
        {enCours ? (
          <>
            <Loader2 className="size-4 animate-spin" /> {t("connexionEnCours")}
          </>
        ) : (
          t("seConnecter")
        )}
      </Button>
    </form>
  );
}
