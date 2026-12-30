"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, useTErreur } from "@/components/form/field";
import { PhotoPicker } from "@/components/ui-kit/photo-picker";
import { cn } from "@/lib/utils";
import { formaterTelephone } from "@/modules/auth/identifiant";
import { creerPersonneAction, modifierPersonneAction } from "../actions";
import { personneSchema } from "../schemas";

type Valeurs = z.input<typeof personneSchema>;

export type PersonneEditee = {
  id: string;
  nom: string;
  telephone: string | null;
  fivorimbavaka: string | null;
  andraikitra: string | null;
  olomBoahosotra: boolean;
  autresInfos: string | null;
  sampanaIds: number[];
  photoUrl: string | null;
};

export function PersonneFormDialog({
  declencheur,
  personne,
  sampana,
  suggestions,
}: {
  declencheur: React.ReactNode;
  personne?: PersonneEditee;
  sampana: { id: number; libelle: string; actif: boolean }[];
  suggestions: { fivorimbavaka: string[]; andraikitra: string[] };
}) {
  const t = useTranslations("personnes");
  const tc = useTranslations("common");
  const tErr = useTErreur();
  const router = useRouter();
  const idListe = useId();
  const [ouvert, setOuvert] = useState(false);
  const [enCours, demarrer] = useTransition();
  const [apercu, setApercu] = useState<string | null>(personne?.photoUrl ?? null);

  const defauts = (): Valeurs => ({
    nom: personne?.nom ?? "",
    telephone: personne?.telephone ? formaterTelephone(personne.telephone) : "",
    fivorimbavaka: personne?.fivorimbavaka ?? "",
    andraikitra: personne?.andraikitra ?? "",
    olomBoahosotra: personne?.olomBoahosotra ?? false,
    autresInfos: personne?.autresInfos ?? "",
    sampanaIds: personne?.sampanaIds ?? [],
  });
  const form = useForm<Valeurs, unknown, z.output<typeof personneSchema>>({
    resolver: zodResolver(personneSchema),
    defaultValues: defauts(),
  });
  const e = form.formState.errors;

  // Sampana proposés : actifs, plus ceux déjà portés par la personne.
  const proposes = sampana.filter((s) => s.actif || personne?.sampanaIds.includes(s.id));

  const soumettre = form.handleSubmit((d) =>
    demarrer(async () => {
      const r = personne ? await modifierPersonneAction({ ...d, id: personne.id }) : await creerPersonneAction(d);
      if (!r.ok) {
        for (const [champ, codes] of Object.entries(r.fieldErrors ?? {})) {
          form.setError(champ as keyof Valeurs, { message: codes[0] });
        }
        return void toast.error(tErr(r.error, r.params));
      }
      toast.success(personne ? t("modifiee") : t("creee"));
      setOuvert(false);
      if (!personne && r.data && typeof r.data === "object" && "id" in r.data) {
        router.push(`/personnes/${(r.data as { id: string }).id}`);
      } else {
        router.refresh();
      }
    }),
  );

  return (
    <Dialog
      open={ouvert}
      onOpenChange={(o) => {
        setOuvert(o);
        if (o) {
          form.reset(defauts());
          setApercu(personne?.photoUrl ?? null);
        }
      }}
    >
      <DialogTrigger asChild>{declencheur}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{personne ? t("modifierTitre") : t("nouvelle")}</DialogTitle>
          <DialogDescription className="sr-only">{t("description")}</DialogDescription>
        </DialogHeader>

        <form id={`${idListe}-form`} onSubmit={soumettre} noValidate className="grid gap-4">
          <PhotoPicker
            label={t("photo")}
            apercu={apercu}
            onChange={(v) => {
              form.setValue("photo", v, { shouldDirty: true });
              setApercu(v || null);
            }}
          />

          <Field label={t("nom")} error={e.nom?.message}>
            {(p) => <Input {...p} {...form.register("nom")} autoComplete="off" autoFocus={!personne} />}
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t("telephone")} error={e.telephone?.message}>
              {(p) => <Input {...p} {...form.register("telephone")} inputMode="tel" placeholder="034 12 345 67" />}
            </Field>
            <Field label={t("olomBoahosotra")}>
              {() => (
                <Controller
                  control={form.control}
                  name="olomBoahosotra"
                  render={({ field }) => (
                    <div role="radiogroup" aria-label={t("olomBoahosotra")} className="bg-muted flex h-9 rounded-lg p-0.5">
                      {[true, false].map((v) => (
                        <button
                          key={String(v)}
                          type="button"
                          role="radio"
                          aria-checked={field.value === v}
                          onClick={() => field.onChange(v)}
                          className={cn(
                            "flex-1 rounded-md text-sm font-medium transition-colors",
                            field.value === v ? "bg-card text-foreground shadow-panel" : "text-muted-foreground",
                          )}
                        >
                          {v ? tc("yes") : tc("no")}
                        </button>
                      ))}
                    </div>
                  )}
                />
              )}
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t("fivorimbavaka")} error={e.fivorimbavaka?.message}>
              {(p) => <Input {...p} {...form.register("fivorimbavaka")} list={`${idListe}-fiv`} autoComplete="off" />}
            </Field>
            <Field label={t("andraikitra")} error={e.andraikitra?.message}>
              {(p) => <Input {...p} {...form.register("andraikitra")} list={`${idListe}-and`} autoComplete="off" />}
            </Field>
            <datalist id={`${idListe}-fiv`}>
              {suggestions.fivorimbavaka.map((v) => <option key={v} value={v} />)}
            </datalist>
            <datalist id={`${idListe}-and`}>
              {suggestions.andraikitra.map((v) => <option key={v} value={v} />)}
            </datalist>
          </div>

          <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-[13px] font-medium">{t("sampana")}</legend>
            <Controller
              control={form.control}
              name="sampanaIds"
              render={({ field }) => (
                <div className="flex flex-wrap gap-2">
                  {proposes.map((s) => {
                    const coche = field.value.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        aria-pressed={coche}
                        onClick={() =>
                          field.onChange(coche ? field.value.filter((x) => x !== s.id) : [...field.value, s.id])
                        }
                        className={cn(
                          "h-8 rounded-full border px-3 text-sm transition-colors",
                          coche ? "border-brand bg-brand-soft text-brand font-medium" : "hover:bg-muted",
                        )}
                      >
                        {s.libelle}
                      </button>
                    );
                  })}
                </div>
              )}
            />
            {e.sampanaIds?.message ? <p className="text-destructive text-[13px]">{tErr(e.sampanaIds.message)}</p> : null}
          </fieldset>

          <Field label={t("autresInfos")} error={e.autresInfos?.message}>
            {(p) => <Textarea {...p} {...form.register("autresInfos")} rows={3} />}
          </Field>
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOuvert(false)} disabled={enCours}>
            {tc("cancel")}
          </Button>
          <Button type="submit" form={`${idListe}-form`} disabled={enCours}>
            {enCours ? <Loader2 className="size-4 animate-spin" /> : null}
            {personne ? tc("save") : tc("create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
