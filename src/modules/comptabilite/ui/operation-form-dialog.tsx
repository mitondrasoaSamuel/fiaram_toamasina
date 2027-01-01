"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowDownLeft, ArrowUpRight, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, useTErreur } from "@/components/form/field";
import { MontantInput } from "@/components/ui-kit/montant-input";
import { SignaturePad } from "@/components/ui-kit/signature-pad";
import { cn } from "@/lib/utils";
import { PersonneCombobox, type PersonneChoisie } from "@/modules/personnes/ui/personne-combobox";
import { saisirOperationAction } from "../actions";
import { MotifCombobox, type ValeurMotif } from "./motif-combobox";

type Erreurs = Partial<Record<"date" | "montant" | "motifId" | "signature" | "signature.nom" | "fanamarinana", string>>;

export function OperationFormDialog({
  motifs,
  aujourdhui,
  soldeTexte,
  peutEncaisser,
  peutDecaisser,
  peutCreerPersonne,
}: {
  motifs: { id: number; libelle: string }[];
  aujourdhui: string;
  soldeTexte: string;
  peutEncaisser: boolean;
  peutDecaisser: boolean;
  peutCreerPersonne: boolean;
}) {
  const t = useTranslations("caisse");
  const tc = useTranslations("common");
  const tErr = useTErreur();
  const router = useRouter();
  const idForm = useId();
  const [ouvert, setOuvert] = useState(false);
  const [enCours, demarrer] = useTransition();

  const [type, setType] = useState<"E" | "D">(peutEncaisser ? "E" : "D");
  const [date, setDate] = useState(aujourdhui);
  const [montant, setMontant] = useState("");
  const [motif, setMotif] = useState<ValeurMotif>(null);
  const [personne, setPersonne] = useState<PersonneChoisie>(null);
  const [fanamarinana, setFanamarinana] = useState("");
  const [signataire, setSignataire] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [cleSignature, setCleSignature] = useState(0);
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [erreurGenerale, setErreurGenerale] = useState<string | null>(null);

  /** Dès qu'on corrige un champ, son message d'erreur disparaît. */
  const corriger = (...champs: (keyof Erreurs)[]) => {
    setErreurs((e) => (champs.some((c) => e[c]) ? { ...e, ...Object.fromEntries(champs.map((c) => [c, undefined])) } : e));
    setErreurGenerale(null);
  };

  const reinitialiser = () => {
    setType(peutEncaisser ? "E" : "D");
    setDate(aujourdhui);
    setMontant("");
    setMotif(null);
    setPersonne(null);
    setFanamarinana("");
    setSignataire("");
    setSignature(null);
    setCleSignature((k) => k + 1);
    setErreurs({});
    setErreurGenerale(null);
  };

  const soumettre = (e: React.FormEvent) => {
    e.preventDefault();
    demarrer(async () => {
      const r = await saisirOperationAction({
        type,
        date,
        montant,
        motifId: motif?.motifId ?? null,
        motifLibelle: motif?.motifLibelle ?? null,
        personneId: personne?.id ?? null,
        fanamarinana,
        signature: signature ? { nom: signataire, image: signature } : null,
      });
      if (!r.ok) {
        const fe: Erreurs = {};
        for (const [k, v] of Object.entries(r.fieldErrors ?? {})) fe[k as keyof Erreurs] = v[0];
        if (r.error === "signatureRequise") fe.signature = r.error;
        if (r.error === "soldeInsuffisant") fe.montant = undefined;
        setErreurs(fe);
        const message = tErr(r.error === "validation" ? Object.values(fe)[0] ?? r.error : r.error, r.params) ?? null;
        // Les erreurs métier (solde insuffisant…) restent affichées dans le formulaire.
        setErreurGenerale(r.error === "validation" ? null : message);
        return void toast.error(message);
      }
      toast.success(t("enregistree", { numero: r.data.numero }));
      setOuvert(false);
      router.refresh();
    });
  };

  return (
    <Dialog
      open={ouvert}
      onOpenChange={(o) => {
        setOuvert(o);
        if (o) reinitialiser();
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" /> {t("nouvelle")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("nouvelle")}</DialogTitle>
          <DialogDescription>
            {t("soldeActuel")} : <span className="text-foreground tabular font-medium">{soldeTexte}</span>
          </DialogDescription>
        </DialogHeader>

        <form id={idForm} onSubmit={soumettre} noValidate className="grid gap-4">
          {erreurGenerale ? (
            <p role="alert" className="border-destructive/30 bg-destructive/10 text-destructive rounded-lg border px-3 py-2 text-sm">
              {erreurGenerale}
            </p>
          ) : null}
          <div role="radiogroup" aria-label={t("type")} className="grid grid-cols-2 gap-2">
            {(["E", "D"] as const).map((v) => {
              const permis = v === "E" ? peutEncaisser : peutDecaisser;
              const Icone = v === "E" ? ArrowDownLeft : ArrowUpRight;
              return (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={type === v}
                  disabled={!permis}
                  onClick={() => {
                    setType(v);
                    corriger("montant");
                  }}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors disabled:opacity-40",
                    type === v && v === "E" && "border-success bg-success/10",
                    type === v && v === "D" && "border-destructive bg-destructive/10",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-8 place-items-center rounded-full",
                      v === "E" ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive",
                    )}
                  >
                    <Icone className="size-4" />
                  </span>
                  <span>
                    <span className="block font-medium">{v === "E" ? t("encaissement") : t("decaissement")}</span>
                    <span className="text-muted-foreground block text-xs">{v === "E" ? t("encaissementCourt") : t("decaissementCourt")}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t("date")} error={erreurs.date}>
              {(p) => <Input {...p} type="date" value={date} max={aujourdhui} onChange={(e) => {
                setDate(e.target.value);
                corriger("date");
              }} required />}
            </Field>
            <Field label={t("montant")} error={erreurs.montant}>
              {(p) => <MontantInput {...p} placeholder="15 000" value={montant} onChange={(v) => {
                setMontant(v);
                corriger("montant");
              }} />}
            </Field>
          </div>

          <Field label={t("antony")} error={erreurs.motifId}>
            {(p) => <MotifCombobox id={p.id} motifs={motifs} valeur={motif} onChange={(v) => {
              setMotif(v);
              corriger("motifId");
            }} invalide={!!erreurs.motifId} />}
          </Field>

          <Field label={t("personne")}>
            {(p) => <PersonneCombobox id={p.id} valeur={personne} onChange={setPersonne} peutCreer={peutCreerPersonne} />}
          </Field>

          {/* Fanamarinana : texte libre et signature, tous deux facultatifs */}
          <fieldset className="bg-muted/60 grid grid-cols-1 gap-3 rounded-xl p-3">
            <legend className="px-1 text-[13px] font-medium">
              {t("fanamarinana")} <span className="text-muted-foreground font-normal">— {t("facultatif")}</span>
            </legend>
            <Field label={t("observation")} error={erreurs.fanamarinana}>
              {(p) => <Textarea {...p} rows={2} maxLength={500} value={fanamarinana} onChange={(e) => {
                setFanamarinana(e.target.value);
                corriger("fanamarinana");
              }} className="bg-card" />}
            </Field>
            <Field label={t("signataire")} error={erreurs["signature.nom"]}>
              {(p) => <Input {...p} value={signataire} onChange={(e) => {
                setSignataire(e.target.value);
                corriger("signature.nom");
              }} autoComplete="off" maxLength={160} className="bg-card" />}
            </Field>
            <SignaturePad key={cleSignature} onChange={(v) => {
              setSignature(v);
              corriger("signature");
            }} label={t("signerIci")} libelleEffacer={t("effacer")} invalide={!!erreurs.signature} />
            {erreurs.signature ? <p className="text-destructive text-[13px]">{tErr(erreurs.signature)}</p> : null}
          </fieldset>
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOuvert(false)} disabled={enCours}>
            {tc("cancel")}
          </Button>
          <Button type="submit" form={idForm} disabled={enCours}>
            {enCours ? <Loader2 className="size-4 animate-spin" /> : null}
            {tc("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
