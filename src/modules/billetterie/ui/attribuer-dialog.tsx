"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, TicketPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Field, useTErreur } from "@/components/form/field";
import { formatAriary } from "@/lib/money";
import { PersonneCombobox, type PersonneChoisie } from "@/modules/personnes/ui/personne-combobox";
import { attribuerAction } from "../actions";

export type TypeChoix = { id: string; libelle: string | null; prix: number; restants: number };

export function AttribuerDialog({
  evenementId,
  types,
  peutEncaisser,
  peutCreerPersonne,
}: {
  evenementId: string;
  types: TypeChoix[];
  peutEncaisser: boolean;
  peutCreerPersonne: boolean;
}) {
  const t = useTranslations("billets");
  const tc = useTranslations("common");
  const tErr = useTErreur();
  const router = useRouter();
  const premierLibre = types.find((x) => x.restants > 0)?.id ?? "";
  const [ouvert, setOuvert] = useState(false);
  const [typeId, setTypeId] = useState(premierLibre);
  const [personne, setPersonne] = useState<PersonneChoisie>(null);
  const [nombre, setNombre] = useState("1");
  const [payer, setPayer] = useState(false);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const [erreurGenerale, setErreurGenerale] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const type = types.find((x) => x.id === typeId);
  const n = Math.max(0, Math.floor(Number(nombre) || 0));

  return (
    <Dialog
      open={ouvert}
      onOpenChange={(o) => {
        setOuvert(o);
        if (o) {
          setTypeId(premierLibre);
          setPersonne(null);
          setNombre("1");
          setPayer(false);
          setErreurs({});
          setErreurGenerale(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button disabled={!premierLibre}>
          <TicketPlus />
          {t("attribuer")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("attribuerTitre")}</DialogTitle>
          <DialogDescription>{t("attribuerTexte")}</DialogDescription>
        </DialogHeader>
        <form
          id="form-attribuer"
          className="grid gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            demarrer(async () => {
              const r = await attribuerAction({ evenementId, typeId, personneId: personne?.id ?? "", nombre, payer });
              if (!r.ok) {
                const fe: Record<string, string> = {};
                for (const [k, v] of Object.entries(r.fieldErrors ?? {})) if (v[0]) fe[k] = v[0];
                setErreurs(fe);
                setErreurGenerale(Object.keys(fe).length === 0 ? (tErr(r.error, r.params) ?? null) : null);
                return void toast.error(tErr(r.error, r.params));
              }
              toast.success(t("attribues", { n: r.data.numeros.length, numeros: r.data.numeros.join(", ") }));
              setOuvert(false);
              router.refresh();
            });
          }}
        >
          {erreurGenerale ? (
            <p role="alert" className="bg-danger-soft text-destructive rounded-lg px-3 py-2 text-sm">
              {erreurGenerale}
            </p>
          ) : null}
          <Field label={t("type")} error={erreurs.typeId}>
            {(p) => (
              <Select value={typeId} onValueChange={setTypeId}>
                <SelectTrigger id={p.id} aria-invalid={p["aria-invalid"]} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {types.map((x) => (
                    <SelectItem key={x.id} value={x.id} disabled={x.restants === 0}>
                      {x.libelle ? `${x.libelle} · ` : ""}
                      {formatAriary(x.prix)}
                      <span className="text-muted-foreground ml-2 text-xs">{t("restantsType", { n: x.restants })}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
          <Field label={t("personne")} error={erreurs.personneId ? "required" : undefined}>
            {(p) => <PersonneCombobox id={p.id} valeur={personne} onChange={setPersonne} peutCreer={peutCreerPersonne} />}
          </Field>
          <Field label={t("nombre")} error={erreurs.nombre} hint={type && n > 0 ? formatAriary(type.prix * n) : undefined}>
            {(p) => (
              <Input
                {...p}
                className="tabular w-28"
                type="number"
                min={1}
                max={Math.min(200, type?.restants ?? 200)}
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
              />
            )}
          </Field>
          {peutEncaisser ? (
            <label className="bg-muted/60 flex items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-sm">
              <span>{t("payerMaintenant")}</span>
              <Switch checked={payer} onCheckedChange={setPayer} />
            </label>
          ) : null}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOuvert(false)} disabled={enCours}>
            {tc("cancel")}
          </Button>
          <Button type="submit" form="form-attribuer" disabled={enCours || !typeId}>
            {enCours ? <Loader2 className="animate-spin" /> : null}
            {t("attribuer")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
