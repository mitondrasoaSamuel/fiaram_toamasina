"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, useTErreur } from "@/components/form/field";
import { changerMotDePasseSchema } from "@/modules/administration/utilisateurs/schemas";
import { changerMotDePasseAction } from "../actions";

type Valeurs = z.input<typeof changerMotDePasseSchema>;

export function ChangerMotDePasseForm() {
  const t = useTranslations("profil");
  const tAuth = useTranslations("auth");
  const tErr = useTErreur();
  const [enCours, demarrer] = useTransition();
  const form = useForm<Valeurs>({
    resolver: zodResolver(changerMotDePasseSchema),
    defaultValues: { actuel: "", nouveau: "", confirmation: "" },
  });
  const e = form.formState.errors;

  return (
    <form
      noValidate
      className="grid max-w-md gap-4"
      onSubmit={form.handleSubmit((d) =>
        demarrer(async () => {
          const r = await changerMotDePasseAction(d);
          if (!r.ok) {
            if (r.error === "motDePasseActuelFaux") form.setError("actuel", { message: r.error });
            return void toast.error(tErr(r.error));
          }
          toast.success(t("change"));
          form.reset();
        }),
      )}
    >
      <Field label={t("motDePasseActuel")} error={e.actuel?.message}>
        {(p) => <Input {...p} {...form.register("actuel")} type="password" autoComplete="current-password" />}
      </Field>
      <Field label={t("nouveau")} error={e.nouveau?.message} hint={tAuth("reinitTexte")}>
        {(p) => <Input {...p} {...form.register("nouveau")} type="password" autoComplete="new-password" />}
      </Field>
      <Field label={t("confirmation")} error={e.confirmation?.message}>
        {(p) => <Input {...p} {...form.register("confirmation")} type="password" autoComplete="new-password" />}
      </Field>
      <div>
        <Button type="submit" disabled={enCours}>
          {enCours ? <Loader2 className="size-4 animate-spin" /> : null}
          {t("changer")}
        </Button>
      </div>
    </form>
  );
}
