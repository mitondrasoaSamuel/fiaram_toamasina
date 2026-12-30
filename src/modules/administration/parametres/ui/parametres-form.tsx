"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Church, ImageUp, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, useTErreur } from "@/components/form/field";
import { modifierParametresAction } from "../actions";
import { LOGO_TAILLE_MAX, LOGO_TYPES, parametresSchema } from "../schemas";
import type { Marque } from "../service";

type Valeurs = z.input<typeof parametresSchema>;

export function ParametresForm({ marque }: { marque: Marque }) {
  const t = useTranslations("parametres");
  const tc = useTranslations("common");
  const tErr = useTErreur();
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const fichier = useRef<HTMLInputElement>(null);
  const [apercuLogo, setApercuLogo] = useState<string | null>(
    marque.aUnLogo ? `/api/fichiers/logo?v=${marque.version}` : null,
  );

  const form = useForm<Valeurs, unknown, z.output<typeof parametresSchema>>({
    resolver: zodResolver(parametresSchema),
    defaultValues: {
      nomEglise: marque.nomEglise,
      sousTitre: marque.sousTitre ?? "",
      couleurPrimaire: marque.couleurPrimaire,
      couleurBandeau: marque.couleurBandeau,
      piedTicket: marque.piedTicket ?? "",
    },
  });
  const e = form.formState.errors;
  const [primaire, bandeau, nom] = useWatch({
    control: form.control,
    name: ["couleurPrimaire", "couleurBandeau", "nomEglise"],
  });

  const choisirLogo = (f: File | undefined) => {
    if (!f) return;
    if (!(LOGO_TYPES as readonly string[]).includes(f.type)) return toast.error(tErr("formatImage"));
    if (f.size > LOGO_TAILLE_MAX) return toast.error(tErr("fichierTropGros"));
    const r = new FileReader();
    r.onload = () => {
      const url = String(r.result);
      form.setValue("logo", url, { shouldDirty: true });
      setApercuLogo(url);
    };
    r.readAsDataURL(f);
  };

  const soumettre = form.handleSubmit((d) =>
    demarrer(async () => {
      const r = await modifierParametresAction(d);
      if (!r.ok) {
        for (const [champ, codes] of Object.entries(r.fieldErrors ?? {})) {
          form.setError(champ as keyof Valeurs, { message: codes[0] });
        }
        return void toast.error(tErr(r.error, r.params));
      }
      toast.success(tc("saved"));
      form.reset({ ...d, sousTitre: d.sousTitre ?? "", piedTicket: d.piedTicket ?? "", logo: undefined });
      router.refresh();
    }),
  );

  return (
    <form onSubmit={soumettre} noValidate className="grid max-w-4xl gap-8 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="grid content-start gap-5">
        <Field label={t("nomEglise")} error={e.nomEglise?.message}>
          {(p) => <Input {...p} {...form.register("nomEglise")} />}
        </Field>
        <Field label={t("sousTitre")} error={e.sousTitre?.message}>
          {(p) => <Input {...p} {...form.register("sousTitre")} />}
        </Field>

        <div className="grid gap-1.5">
          <span className="text-[13px] font-medium">{t("logo")}</span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="bg-muted grid size-14 place-items-center overflow-hidden rounded-xl border">
              {apercuLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={apercuLogo} alt="" className="size-full object-contain" />
              ) : (
                <Church className="text-muted-foreground size-6" />
              )}
            </span>
            <input
              ref={fichier}
              type="file"
              accept={LOGO_TYPES.join(",")}
              className="sr-only"
              onChange={(ev) => choisirLogo(ev.target.files?.[0])}
              aria-label={t("logo")}
            />
            <Button type="button" variant="outline" size="sm" onClick={() => fichier.current?.click()}>
              <ImageUp className="size-4" /> {t("logo")}
            </Button>
            {apercuLogo ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  form.setValue("logo", "", { shouldDirty: true });
                  setApercuLogo(null);
                  if (fichier.current) fichier.current.value = "";
                }}
              >
                <Trash2 className="size-4" /> {t("supprimerLogo")}
              </Button>
            ) : null}
          </div>
          <p className="text-muted-foreground text-[13px]">{t("logoAide")}</p>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <CouleurField label={t("couleurPrimaire")} error={e.couleurPrimaire?.message} {...form.register("couleurPrimaire")} valeur={primaire} onCouleur={(v) => form.setValue("couleurPrimaire", v, { shouldDirty: true, shouldValidate: true })} />
          <CouleurField label={t("couleurBandeau")} error={e.couleurBandeau?.message} {...form.register("couleurBandeau")} valeur={bandeau} onCouleur={(v) => form.setValue("couleurBandeau", v, { shouldDirty: true, shouldValidate: true })} />
        </div>

        <Field label={t("piedTicket")} error={e.piedTicket?.message}>
          {(p) => <Input {...p} {...form.register("piedTicket")} />}
        </Field>

        <div>
          <Button type="submit" disabled={enCours || !form.formState.isDirty}>
            {enCours ? <Loader2 className="size-4 animate-spin" /> : null}
            {tc("save")}
          </Button>
        </div>
      </div>

      <aside aria-label={t("apercu")} className="grid content-start gap-2">
        <p className="text-muted-foreground text-[13px] font-medium">{t("apercu")}</p>
        <div className="bg-muted/50 overflow-hidden rounded-xl">
          <div className="px-4 py-5 text-white" style={{ background: /^#[0-9a-fA-F]{6}$/.test(bandeau) ? bandeau : undefined }}>
            <p className="text-xs text-white/70">{nom}</p>
            <p className="mt-1 font-semibold">{t("apercu")}</p>
          </div>
          <div className="grid gap-2 p-4">
            <span
              className="rounded-md px-3 py-2 text-center text-sm font-medium text-white"
              style={{ background: /^#[0-9a-fA-F]{6}$/.test(primaire) ? primaire : undefined }}
            >
              Bouton
            </span>
          </div>
        </div>
      </aside>
    </form>
  );
}

function CouleurField({
  label,
  error,
  valeur,
  onCouleur,
  ...input
}: {
  label: string;
  error?: string;
  valeur: string;
  onCouleur: (v: string) => void;
} & React.ComponentProps<"input">) {
  return (
    <Field label={label} error={error}>
      {(p) => (
        <div className="flex gap-2">
          <input
            type="color"
            value={/^#[0-9a-fA-F]{6}$/.test(valeur) ? valeur : "#000000"}
            onChange={(ev) => onCouleur(ev.target.value.toUpperCase())}
            className="h-9 w-11 shrink-0 cursor-pointer rounded-md border bg-transparent p-1"
            aria-label={label}
          />
          <Input {...p} {...input} className="font-mono uppercase" maxLength={7} />
        </div>
      )}
    </Field>
  );
}
