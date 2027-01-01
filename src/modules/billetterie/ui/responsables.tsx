"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Banknote, Loader2, MoreHorizontal, TicketCheck, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Confirmation } from "@/components/ui-kit/confirmation";
import { Field, useTErreur } from "@/components/form/field";
import { formatAriary } from "@/lib/money";
import { cn } from "@/lib/utils";
import { PersonneCombobox, type PersonneChoisie } from "@/modules/personnes/ui/personne-combobox";
import { assignerResponsableAction, consommerAction, payerAction, retirerResponsableAction } from "../actions";
import { useImpression } from "./use-impression";

export type SegmentCarte = { de: number; a: number; responsableId: string | null; nom: string | null; pris: boolean };

/** Au-delà, la grille serait illisible : on garde la liste des tranches. */
const GRILLE_MAX = 600;

/**
 * Confier une tranche de numéros à un responsable qui les vend. La carte
 * montre les numéros libres et ceux déjà confiés ; on choisit la tranche
 * en touchant le premier puis le dernier numéro (ou en les tapant).
 */
export function ConfierBilletsDialog({
  evenementId,
  carte,
  peutCreerPersonne,
}: {
  evenementId: string;
  carte: SegmentCarte[];
  peutCreerPersonne: boolean;
}) {
  const t = useTranslations("billets");
  const tc = useTranslations("common");
  const tErr = useTErreur();
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [personne, setPersonne] = useState<PersonneChoisie>(null);
  const [de, setDe] = useState("");
  const [a, setA] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  const max = carte.at(-1)?.a ?? 0;
  const proprietaire = (n: number) => carte.find((sg) => n >= sg.de && n <= sg.a) ?? null;
  const libres = carte.filter((sg) => !sg.pris);
  const confies = carte.filter((sg) => sg.pris);
  const plage = (x: SegmentCarte) => (x.de === x.a ? String(x.de) : `${x.de}–${x.a}`);
  const nDe = Number(de);
  const nA = Number(a || de);
  const selection = Number.isInteger(nDe) && Number.isInteger(nA) && nDe >= 1 && nA >= nDe && nA <= max ? { de: nDe, a: nA } : null;
  const dansSelection = (n: number) => !!selection && n >= selection.de && n <= selection.a;
  // Numéros de la sélection déjà confiés à quelqu'un d'autre (ils ne seront pas repris).
  const conflits: number[] = [];
  let aConfier = 0;
  if (selection) {
    for (let n = selection.de; n <= selection.a; n++) {
      const p = proprietaire(n);
      if (p?.pris && p.responsableId !== personne?.id) conflits.push(n);
      else if (!p?.pris) aConfier++;
    }
  }

  const toucher = (n: number) => {
    if (proprietaire(n)?.pris) return;
    if (!de || a) {
      setDe(String(n));
      setA("");
    } else if (n < nDe) {
      setA(de);
      setDe(String(n));
    } else setA(String(n));
  };

  return (
    <Dialog
      open={ouvert}
      onOpenChange={(o) => {
        setOuvert(o);
        if (o) {
          setPersonne(null);
          setDe("");
          setA("");
          setErreur(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <UserPlus />
          {t("confier")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("confierTitre")}</DialogTitle>
          <DialogDescription>{t("confierTexte")}</DialogDescription>
        </DialogHeader>
        <form
          id="form-confier"
          className="grid grid-cols-1 gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            demarrer(async () => {
              const r = await assignerResponsableAction({ evenementId, personneId: personne?.id ?? "", de, a: a || de });
              if (!r.ok) {
                const code = r.fieldErrors?.a?.[0] ?? r.fieldErrors?.de?.[0] ?? (r.fieldErrors?.personneId ? "required" : r.error);
                const message = tErr(code, r.params ?? { max }) ?? null;
                setErreur(message);
                return void toast.error(message);
              }
              toast.success(t("confieOk", { n: r.data.billets, nom: personne?.nom ?? "" }));
              setOuvert(false);
              router.refresh();
            });
          }}
        >
          {erreur ? (
            <p role="alert" className="bg-danger-soft text-destructive rounded-lg px-3 py-2 text-sm">
              {erreur}
            </p>
          ) : null}
          <Field label={t("responsable")}>
            {(p) => <PersonneCombobox id={p.id} valeur={personne} onChange={setPersonne} peutCreer={peutCreerPersonne} />}
          </Field>

          {/* Carte des numéros : libres, confiés, sélection */}
          <section className="bg-muted/60 grid gap-3 rounded-xl p-3" aria-label={t("carteTitre")}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[13px] font-medium">{t("carteTitre")}</h3>
              <div className="text-muted-foreground flex flex-wrap items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5"><span className="bg-card size-3 rounded-sm ring-1 ring-border" />{t("carteLibres")}</span>
                <span className="inline-flex items-center gap-1.5"><span className="bg-warning-soft size-3 rounded-sm" />{t("cartePris")}</span>
                <span className="inline-flex items-center gap-1.5"><span className="bg-brand size-3 rounded-sm" />{t("carteSelection")}</span>
              </div>
            </div>
            <ul className="grid gap-1 text-sm">
              <li>
                {libres.length ? (
                  <span><span className="text-muted-foreground">{t("carteLibres")} : </span><span className="tabular font-medium">{libres.map(plage).join(", ")}</span></span>
                ) : (
                  <span className="text-muted-foreground">{t("aucunLibre")}</span>
                )}
              </li>
              {confies.length ? (
                <li>
                  <span className="text-muted-foreground">{t("cartePris")} : </span>
                  {confies.map((x, i) => (
                    <span key={x.de} className="tabular">
                      {i > 0 ? " · " : ""}
                      <span className="font-medium">{x.nom ?? t("cartePris")}</span> {plage(x)}
                    </span>
                  ))}
                </li>
              ) : null}
            </ul>
            {max > 0 && max <= GRILLE_MAX ? (
              <>
                <p className="text-muted-foreground text-xs">{t("carteAide")}</p>
                <div className="grid max-h-56 grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1 overflow-y-auto pr-1">
                  {Array.from({ length: max }, (_, i) => i + 1).map((n) => {
                    const p = proprietaire(n);
                    const pris = !!p?.pris;
                    const choisi = dansSelection(n);
                    return (
                      <button
                        key={n}
                        type="button"
                        disabled={pris}
                        onClick={() => toucher(n)}
                        title={pris ? `${n} · ${p?.nom ?? t("cartePris")}` : String(n)}
                        aria-label={pris ? `${n} · ${p?.nom ?? t("cartePris")}` : String(n)}
                        aria-pressed={choisi}
                        className={cn(
                          "tabular h-8 rounded-md text-xs font-medium transition-colors",
                          choisi
                            ? pris && p!.responsableId !== personne?.id
                              ? "bg-destructive text-white"
                              : "bg-brand text-primary-foreground"
                            : pris
                              ? "bg-warning-soft text-warning cursor-not-allowed disabled:opacity-100"
                              : "bg-card hover:bg-brand-soft ring-border ring-1",
                        )}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : null}
          </section>

          <div className="grid grid-cols-2 gap-3">
            <Field label={t("du")}>
              {(p) => <Input {...p} className="tabular" type="number" min={1} max={max} value={de} onChange={(e) => setDe(e.target.value)} />}
            </Field>
            <Field label={t("au")}>
              {(p) => <Input {...p} className="tabular" type="number" min={1} max={max} value={a} onChange={(e) => setA(e.target.value)} />}
            </Field>
          </div>
          {selection ? (
            <div className="grid gap-1 text-sm" aria-live="polite">
              <p className="font-medium">{t("selectionResume", { n: aConfier })}</p>
              {conflits.length ? (
                <p className="text-destructive">{t("selectionConflit", { numeros: conflits.slice(0, 8).join(", ") + (conflits.length > 8 ? "…" : "") })}</p>
              ) : null}
            </div>
          ) : null}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOuvert(false)} disabled={enCours}>
            {tc("cancel")}
          </Button>
          <Button type="submit" form="form-confier" disabled={enCours || !personne || !selection}>
            {enCours ? <Loader2 className="animate-spin" /> : null}
            {t("confier")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Reprendre une tranche à son responsable. */
export function ReprendreTranche({ evenementId, personneId, nom, de, a }: { evenementId: string; personneId: string; nom: string; de: number; a: number }) {
  const t = useTranslations("billets");
  const tErr = useTErreur();
  const router = useRouter();
  return (
    <Confirmation
      declencheur={
        <Button variant="ghost" size="icon-xs" aria-label={`${t("reprendre")} ${de}–${a}`} title={t("reprendre")}>
          <X />
        </Button>
      }
      titre={t("reprendreTitre", { de, a, nom })}
      description={t("reprendreTexte")}
      libelleConfirmer={t("reprendre")}
      destructif
      onConfirmer={async () => {
        const r = await retirerResponsableAction({ evenementId, personneId, de, a });
        if (!r.ok) {
          toast.error(tErr(r.error, r.params));
          return false;
        }
        toast.success(t("reprisOk", { n: r.data.billets }));
        router.refresh();
      }}
    />
  );
}

export type BilletAction = {
  id: string;
  numero: number;
  statut: "DISPONIBLE" | "RESERVE" | "PAYE" | "CONSOMME";
  paye: boolean;
  prix: number;
  acheteur: string | null;
  responsable: string | null;
};

/**
 * Actions directes sur un billet, depuis sa ligne : encaisser, consommer
 * (payé ou non). Un billet non payé ne se consomme qu'après confirmation
 * et s'il a quelqu'un à qui réclamer l'argent.
 */
export function ActionsBillet({
  evenementId,
  billet: b,
  droits,
}: {
  evenementId: string;
  billet: BilletAction;
  droits: { encaisser: boolean; consommer: boolean };
}) {
  const t = useTranslations("billets");
  const tc = useTranslations("common");
  const tErr = useTErreur();
  const router = useRouter();
  const imprimer = useImpression();
  const [confirmer, setConfirmer] = useState(false);
  const [enCours, demarrer] = useTransition();

  const qui = b.acheteur ?? b.responsable;
  const encaissable = droits.encaisser && !b.paye && (b.statut === "RESERVE" || b.statut === "CONSOMME" || (b.statut === "DISPONIBLE" && !!b.responsable));
  const consommable = droits.consommer && b.statut !== "CONSOMME" && (b.paye || !!qui);
  if (!encaissable && !consommable) return null;

  const encaisser = () =>
    demarrer(async () => {
      const r = await payerAction({ evenementId, billetIds: [b.id] });
      if (!r.ok) return void toast.error(tErr(r.error, r.params));
      toast.success(t("encaisseOk", { numero: b.numero, montant: formatAriary(r.data.montant) }));
      router.refresh();
    });

  const consommer = () =>
    demarrer(async () => {
      const r = await consommerAction({ evenementId, billetIds: [b.id], nonPayes: !b.paye });
      if (!r.ok) {
        toast.error(tErr(r.error, r.params));
        return;
      }
      setConfirmer(false);
      toast.success(t("consommesOk", { n: 1 }));
      imprimer(r.data);
      router.refresh();
    });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={t("actionsBillet", { numero: b.numero })} disabled={enCours}>
            {enCours ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {encaissable ? (
            <DropdownMenuItem onSelect={encaisser}>
              <Banknote className="size-4" /> {t("encaisserUn", { montant: formatAriary(b.prix) })}
            </DropdownMenuItem>
          ) : null}
          {consommable ? (
            <DropdownMenuItem onSelect={() => setConfirmer(true)}>
              <TicketCheck className="size-4" /> {b.paye ? t("consommerUn") : t("consommerSansPaiement")}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirmer} onOpenChange={setConfirmer}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{b.paye ? t("consommerPayeTitre", { numero: b.numero }) : t("consommerNonPayeTitre", { numero: b.numero })}</AlertDialogTitle>
            <AlertDialogDescription>
              {b.paye ? t("consommerPayeTexte") : t("consommerNonPayeTexte", { montant: formatAriary(b.prix), qui: qui ?? "—" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={enCours}>{tc("cancel")}</AlertDialogCancel>
            <Button variant={b.paye ? "default" : "destructive"} onClick={consommer} disabled={enCours}>
              {enCours ? <Loader2 className="animate-spin" /> : null}
              {b.paye ? t("consommerUn") : t("consommerSansPaiement")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
