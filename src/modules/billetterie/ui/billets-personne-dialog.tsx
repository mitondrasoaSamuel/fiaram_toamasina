"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Banknote, Loader2, Printer, Ticket, TicketCheck, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Confirmation } from "@/components/ui-kit/confirmation";
import { useTErreur } from "@/components/form/field";
import { formatAriary } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  billetsPersonneAction,
  consommerAction,
  payerAction,
  reimprimerAction,
  retirerAction,
} from "../actions";
import { useImpression } from "./use-impression";

type Billet = {
  id: string;
  numero: number;
  statut: "DISPONIBLE" | "RESERVE" | "PAYE" | "CONSOMME";
  type: { libelle: string | null; prix: number };
  _count: { impressions: number };
};

export type DroitsBillets = { encaisser: boolean; retirer: boolean; consommer: boolean; reimprimer: boolean };

/**
 * Billets d'une personne pour un événement : encaissement, retrait,
 * consommation définitive (avec impression) et réimpression en duplicata.
 */
export function BilletsPersonneDialog({
  evenementId,
  personne,
  droits,
  declencheur,
}: {
  evenementId: string;
  personne: { id: string; nom: string };
  droits: DroitsBillets;
  declencheur?: React.ReactNode;
}) {
  const t = useTranslations("billets");
  const tErr = useTErreur();
  const router = useRouter();
  const imprimer = useImpression();
  const [ouvert, setOuvert] = useState(false);
  const [billets, setBillets] = useState<Billet[] | null>(null);
  const [choixReserves, setChoixReserves] = useState<Set<string>>(new Set());
  const [choixPayes, setChoixPayes] = useState<Set<string>>(new Set());
  const [enCours, demarrer] = useTransition();

  const charger = useCallback(async () => {
    const r = await billetsPersonneAction({ evenementId, personneId: personne.id });
    if (!r.ok) return void toast.error(tErr(r.error));
    const liste = r.data as Billet[];
    setBillets(liste);
    setChoixReserves(new Set(liste.filter((b) => b.statut === "RESERVE").map((b) => b.id)));
    setChoixPayes(new Set(liste.filter((b) => b.statut === "PAYE").map((b) => b.id)));
  }, [evenementId, personne.id, tErr]);

  const reserves = billets?.filter((b) => b.statut === "RESERVE") ?? [];
  const payes = billets?.filter((b) => b.statut === "PAYE") ?? [];
  const consommes = billets?.filter((b) => b.statut === "CONSOMME") ?? [];
  const selRes = reserves.filter((b) => choixReserves.has(b.id));
  const selPay = payes.filter((b) => choixPayes.has(b.id));

  const apres = async () => {
    await charger();
    router.refresh();
  };

  const executer = (fn: () => Promise<{ ok: boolean; error?: string; params?: Record<string, string | number> }>, succes: string) =>
    demarrer(async () => {
      const r = await fn();
      if (!r.ok) {
        toast.error(tErr(r.error, r.params));
        await apres();
        return;
      }
      toast.success(succes);
      await apres();
    });

  return (
    <Dialog
      open={ouvert}
      onOpenChange={(o) => {
        setOuvert(o);
        if (o) void charger();
        else setBillets(null);
      }}
    >
      <DialogTrigger asChild>
        {declencheur ?? (
          <Button variant="ghost" size="sm">
            {t("gererBouton")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("gerer", { nom: personne.nom })}</DialogTitle>
          <DialogDescription className="sr-only">{t("description")}</DialogDescription>
        </DialogHeader>

        {billets === null ? (
          <div className="grid place-items-center py-10">
            <Loader2 className="text-muted-foreground size-5 animate-spin" />
          </div>
        ) : billets.length === 0 ? (
          <p className="text-muted-foreground py-6 text-center text-sm">{t("aucun")}</p>
        ) : (
          <div className="grid gap-5">
            {reserves.length > 0 ? (
              <Section
                titre={t("reserves")}
                billets={reserves}
                choix={choixReserves}
                setChoix={setChoixReserves}
                libelleTout={t("toutCocher")}
                ton="attente"
                actions={
                  <>
                    {droits.retirer ? (
                      <Confirmation
                        declencheur={
                          <Button variant="ghost" size="sm" disabled={enCours || selRes.length === 0}>
                            <Undo2 />
                            {t("retirer")}
                          </Button>
                        }
                        titre={t("retirer")}
                        description={t("retirerTexte", { numeros: selRes.map((b) => b.numero).join(", ") })}
                        libelleConfirmer={t("retirer")}
                        destructif
                        onConfirmer={async () =>
                          executer(() => retirerAction({ evenementId, billetIds: selRes.map((b) => b.id) }), t("retiresOk", { n: selRes.length }))
                        }
                      />
                    ) : null}
                    {droits.encaisser ? (
                      <Button
                        size="sm"
                        disabled={enCours || selRes.length === 0}
                        onClick={() =>
                          executer(
                            () => payerAction({ evenementId, billetIds: selRes.map((b) => b.id) }),
                            t("payesOk", { n: selRes.length, montant: formatAriary(selRes.reduce((s, b) => s + b.type.prix, 0)) }),
                          )
                        }
                      >
                        <Banknote />
                        {t("payer")} · {formatAriary(selRes.reduce((s, b) => s + b.type.prix, 0))}
                      </Button>
                    ) : null}
                  </>
                }
              />
            ) : null}

            {payes.length > 0 ? (
              <Section
                titre={t("payesSection")}
                billets={payes}
                choix={choixPayes}
                setChoix={setChoixPayes}
                libelleTout={t("toutCocher")}
                ton="pret"
                actions={
                  droits.consommer ? (
                    <Confirmation
                      declencheur={
                        <Button size="sm" disabled={enCours || selPay.length === 0}>
                          <TicketCheck />
                          {t("confirmerConsommation", { n: selPay.length })}
                        </Button>
                      }
                      titre={t("consommerTitre")}
                      description={
                        <>
                          {t("consommerTexte", { nom: personne.nom })}
                          <span className="text-foreground tabular mt-2 block font-medium">
                            n° {selPay.map((b) => b.numero).join(", ")}
                          </span>
                        </>
                      }
                      libelleConfirmer={t("confirmerConsommation", { n: selPay.length })}
                      onConfirmer={async () => {
                        const r = await consommerAction({ evenementId, billetIds: selPay.map((b) => b.id) });
                        if (!r.ok) {
                          toast.error(tErr(r.error, r.params));
                          await apres();
                          return false;
                        }
                        toast.success(t("consommesOk", { n: r.data.tickets.length }));
                        imprimer(r.data);
                        await apres();
                      }}
                    />
                  ) : null
                }
              />
            ) : null}

            {consommes.length > 0 ? (
              <section>
                <h3 className="text-muted-foreground mb-2 text-xs font-medium">{t("consommesSection")}</h3>
                <ul className="bg-muted/50 divide-background divide-y rounded-xl">
                  {consommes.map((b) => (
                    <li key={b.id} className="flex items-center gap-3 px-3.5 py-2">
                      <Ligne b={b} />
                      <span className="text-muted-foreground hidden text-xs sm:inline">{t("dejaImprime", { n: b._count.impressions })}</span>
                      {droits.reimprimer ? (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          disabled={enCours}
                          aria-label={`${t("reimprimer")} n° ${b.numero}`}
                          title={t("reimprimer")}
                          onClick={() =>
                            demarrer(async () => {
                              const r = await reimprimerAction({ billetIds: [b.id] });
                              if (!r.ok) return void toast.error(tErr(r.error));
                              imprimer(r.data);
                              await apres();
                            })
                          }
                        >
                          <Printer />
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Ligne({ b }: { b: Billet }) {
  return (
    <>
      <Ticket className="text-muted-foreground size-4 shrink-0" strokeWidth={1.5} />
      <span className="tabular w-12 shrink-0 font-semibold">{b.numero}</span>
      <span className="text-muted-foreground min-w-0 flex-1 truncate text-sm">
        {b.type.libelle ? `${b.type.libelle} · ` : ""}
        {formatAriary(b.type.prix)}
      </span>
    </>
  );
}

function Section({
  titre,
  billets,
  choix,
  setChoix,
  libelleTout,
  actions,
  ton,
}: {
  titre: string;
  billets: Billet[];
  choix: Set<string>;
  setChoix: (s: Set<string>) => void;
  libelleTout: string;
  actions: React.ReactNode;
  ton: "attente" | "pret";
}) {
  const tous = billets.every((b) => choix.has(b.id));
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-xs font-medium">
          <span className={cn("size-1.5 rounded-full", ton === "attente" ? "bg-warning" : "bg-success")} aria-hidden />
          {titre}
        </h3>
        <label className="text-muted-foreground flex items-center gap-2 text-xs">
          <Checkbox checked={tous} onCheckedChange={(c) => setChoix(new Set(c ? billets.map((b) => b.id) : []))} />
          {libelleTout}
        </label>
      </div>
      <ul className="bg-muted/50 divide-background divide-y rounded-xl">
        {billets.map((b) => (
          <li key={b.id}>
            <label className="flex cursor-pointer items-center gap-3 px-3.5 py-2">
              <Checkbox
                checked={choix.has(b.id)}
                onCheckedChange={(c) => {
                  const s = new Set(choix);
                  if (c) s.add(b.id);
                  else s.delete(b.id);
                  setChoix(s);
                }}
                aria-label={`n° ${b.numero}`}
              />
              <Ligne b={b} />
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap justify-end gap-2">{actions}</div>
    </section>
  );
}
