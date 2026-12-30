"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, useTErreur } from "@/components/form/field";
import { cn } from "@/lib/utils";
import { formaterTelephone } from "@/modules/auth/identifiant";
import { creerUtilisateurAction, modifierUtilisateurAction } from "../actions";
import { creerUtilisateurSchema, modifierUtilisateurSchema, ROLES_VALEURS } from "../schemas";
import { LienDialog } from "./lien-dialog";

type Role = (typeof ROLES_VALEURS)[number];
export type UtilisateurEdite = { id: string; nom: string; email: string | null; telephone: string | null; roles: Role[] };

type Valeurs = {
  nom: string;
  email: string;
  telephone: string;
  roles: Role[];
  mode: "lien" | "motDePasse";
  motDePasse: string;
};

export function UtilisateurFormDialog({ declencheur, utilisateur }: { declencheur: React.ReactNode; utilisateur?: UtilisateurEdite }) {
  const t = useTranslations("utilisateurs");
  const tc = useTranslations("common");
  const tRoles = useTranslations("roles");
  const tErr = useTErreur();
  const router = useRouter();
  const idForm = useId();
  const [ouvert, setOuvert] = useState(false);
  const [lien, setLien] = useState<{ url: string; nom: string } | null>(null);
  const [enCours, demarrer] = useTransition();

  const defauts = (): Valeurs => ({
    nom: utilisateur?.nom ?? "",
    email: utilisateur?.email ?? "",
    telephone: utilisateur?.telephone ? formaterTelephone(utilisateur.telephone) : "",
    roles: utilisateur?.roles ?? [],
    mode: "lien",
    motDePasse: "",
  });
  const schema = utilisateur ? modifierUtilisateurSchema : creerUtilisateurSchema;
  const form = useForm<Valeurs>({
    // Le schéma de modification ignore mode / motDePasse.
    resolver: zodResolver(schema as unknown as z.ZodType<Valeurs, Valeurs>),
    defaultValues: defauts(),
  });
  const mode = useWatch({ control: form.control, name: "mode" });
  const e = form.formState.errors;

  const soumettre = form.handleSubmit((d) =>
    demarrer(async () => {
      const r = utilisateur
        ? await modifierUtilisateurAction({ ...d, id: utilisateur.id })
        : await creerUtilisateurAction(d);
      if (!r.ok) {
        for (const [champ, codes] of Object.entries(r.fieldErrors ?? {})) {
          form.setError(champ as keyof Valeurs, { message: codes[0] });
        }
        return void toast.error(tErr(r.error, r.params));
      }
      toast.success(utilisateur ? t("modifie") : t("cree"));
      setOuvert(false);
      const data = r.data as { lien?: string | null } | null | undefined;
      if (data?.lien) setLien({ url: data.lien, nom: d.nom });
      router.refresh();
    }),
  );

  return (
    <>
      <Dialog
        open={ouvert}
        onOpenChange={(o) => {
          setOuvert(o);
          if (o) form.reset(defauts());
        }}
      >
        <DialogTrigger asChild>{declencheur}</DialogTrigger>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{utilisateur ? t("modifierTitre") : t("nouveau")}</DialogTitle>
            <DialogDescription>{t("contactAide")}</DialogDescription>
          </DialogHeader>
          <form id={idForm} onSubmit={soumettre} noValidate className="grid gap-4">
            <Field label={t("nom")} error={e.nom?.message}>
              {(p) => <Input {...p} {...form.register("nom")} autoComplete="off" />}
            </Field>
            <Field label={t("telephone")} error={e.telephone?.message} hint={t("telephoneAide")}>
              {(p) => <Input {...p} {...form.register("telephone")} inputMode="tel" placeholder="034 12 345 67" autoComplete="off" />}
            </Field>
            {utilisateur?.email ? (
              <p className="text-muted-foreground -mt-2 text-xs">{t("emailExistant", { email: utilisateur.email })}</p>
            ) : null}

            <fieldset className="grid gap-2">
              <legend className="mb-1 text-[13px] font-medium">{t("roles")}</legend>
              <Controller
                control={form.control}
                name="roles"
                render={({ field }) => (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {ROLES_VALEURS.map((r) => {
                      const coche = field.value.includes(r);
                      return (
                        <label
                          key={r}
                          className={cn(
                            "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm",
                            coche && "border-brand bg-brand-soft",
                          )}
                        >
                          <Checkbox
                            checked={coche}
                            onCheckedChange={(v) => field.onChange(v ? [...field.value, r] : field.value.filter((x) => x !== r))}
                          />
                          {tRoles(r)}
                        </label>
                      );
                    })}
                  </div>
                )}
              />
              {e.roles?.message ? <p className="text-destructive text-[13px]">{tErr(e.roles.message)}</p> : null}
            </fieldset>

            {!utilisateur ? (
              <fieldset className="grid gap-2">
                <legend className="mb-1 text-[13px] font-medium">{t("motDePasseInitial")}</legend>
                <Controller
                  control={form.control}
                  name="mode"
                  render={({ field }) => (
                    <div role="radiogroup" className="bg-muted flex rounded-lg p-0.5">
                      {(["lien", "motDePasse"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          role="radio"
                          aria-checked={field.value === m}
                          onClick={() => field.onChange(m)}
                          className={cn(
                            "flex-1 rounded-md px-2 py-1.5 text-sm font-medium",
                            field.value === m ? "bg-card shadow-panel" : "text-muted-foreground",
                          )}
                        >
                          {m === "lien" ? t("modeLien") : t("modeMotDePasse")}
                        </button>
                      ))}
                    </div>
                  )}
                />
                {mode === "lien" ? (
                  <p className="text-muted-foreground text-[13px]">{t("modeLienAide")}</p>
                ) : (
                  <Field label={t("motDePasseInitial")} error={e.motDePasse?.message}>
                    {(p) => <Input {...p} {...form.register("motDePasse")} type="password" autoComplete="new-password" />}
                  </Field>
                )}
              </fieldset>
            ) : null}
          </form>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOuvert(false)} disabled={enCours}>
              {tc("cancel")}
            </Button>
            <Button type="submit" form={idForm} disabled={enCours}>
              {enCours ? <Loader2 className="size-4 animate-spin" /> : null}
              {utilisateur ? tc("save") : tc("create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <LienDialog lien={lien?.url ?? null} nom={lien?.nom ?? ""} heures={72} onClose={() => setLien(null)} />
    </>
  );
}
