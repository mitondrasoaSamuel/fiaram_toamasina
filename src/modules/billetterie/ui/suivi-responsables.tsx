import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { AlertTriangle } from "lucide-react";
import { Panel } from "@/components/ui-kit/panel";
import { formatAriary } from "@/lib/money";
import { cn } from "@/lib/utils";
import { formaterTelephone } from "@/modules/auth/identifiant";
import { peut } from "@/modules/auth/permissions";
import type { UtilisateurSession } from "@/modules/auth/service";
import { billetterieService } from "..";
import { ActionsBillet, ConfierBilletsDialog, ReprendreTranche } from "./responsables";

type Evenement = NonNullable<Awaited<ReturnType<typeof billetterieService.obtenirEvenement>>>;

/**
 * Suivi d'un événement, à part de la liste des billets : billets consommés
 * pas encore payés (à qui réclamer l'argent) et responsables (vendeurs).
 */
export async function SuiviResponsables({ u, evenement }: { u: UtilisateurSession; evenement: Evenement }) {
  const [t, format, st, responsables, nonPayes, carte] = await Promise.all([
    getTranslations("billets"),
    getFormatter(),
    billetterieService.statistiques(evenement.id),
    billetterieService.responsables(evenement.id),
    billetterieService.consommesNonPayes(evenement.id),
    billetterieService.carteNumeros(evenement.id),
  ]);
  const droits = { encaisser: peut(u.roles, "billet.encaisser"), consommer: peut(u.roles, "billet.consommer") };
  const gererResponsables = peut(u.roles, "billet.attribuer") && !evenement.archiveAt;
  const nomType = (x: { libelle: string | null; prix: number }) => (x.libelle ? `${x.libelle} · ${formatAriary(x.prix)}` : formatAriary(x.prix));
  const moment = (d: Date) => format.dateTime(d, { dateStyle: "short", timeStyle: "short", timeZone: "Indian/Antananarivo" });
  const action = (b: (typeof nonPayes)[number]) => ({
    id: b.id,
    numero: b.numero,
    statut: b.statut,
    paye: !!b.payeAt,
    prix: b.type.prix,
    acheteur: b.personne?.nom ?? null,
    responsable: b.responsable?.nom ?? null,
  });

  return (
      <div className="grid grid-cols-1 gap-4 px-5 pb-4 sm:px-7">
        {/* Billets entrés sans avoir été payés : bien en vue, avec à qui réclamer l'argent */}
        {nonPayes.length > 0 ? (
          <section aria-labelledby="titre-non-payes" className="bg-danger-soft/70 rounded-2xl px-4 py-3.5 sm:px-5">
            <div className="flex flex-wrap items-start gap-3">
              <AlertTriangle className="text-destructive mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
              <div className="min-w-0 flex-1">
                <h2 id="titre-non-payes" className="text-destructive text-[15px] font-semibold">
                  {t("nonPayesTitre")}
                </h2>
                <p className="text-destructive/90 text-sm">
                  {t("nonPayesTexte", { n: st.consommesNonPayes, montant: formatAriary(st.montantConsommesNonPayes) })}
                </p>
              </div>
            </div>
            <ul className="bg-card divide-background mt-3 divide-y rounded-xl">
              {nonPayes.map((b) => (
                <li key={b.id} className="flex items-center gap-3 px-3.5 py-2.5">
                  <span className="tabular w-10 shrink-0 font-semibold">{b.numero}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {t("aReclamer")} {b.personne?.nom ?? b.responsable?.nom}
                    </span>
                    <span className="text-muted-foreground block truncate text-xs">
                      {[
                        nomType(b.type),
                        b.personne && b.responsable ? `${t("responsable")} : ${b.responsable.nom}` : null,
                        b.consommeAt ? t("consommeLe", { date: moment(b.consommeAt) }) : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="tabular text-destructive shrink-0 text-sm font-semibold">{formatAriary(b.type.prix)}</span>
                  <ActionsBillet evenementId={evenement.id} billet={action(b)} droits={droits} />
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <p className="bg-success-soft text-success rounded-2xl px-4 py-3 text-sm font-medium sm:px-5">{t("aucunNonPaye")}</p>
        )}

        {/* Responsables (vendeurs) : leurs tranches et ce qu'ils doivent */}
        <Panel
          title={t("responsables")}
          actions={
            gererResponsables ? (
              <ConfierBilletsDialog evenementId={evenement.id} carte={carte} peutCreerPersonne={peut(u.roles, "personnes.ecrire")} />
            ) : null
          }
        >
          {responsables.length === 0 ? (
            <p className="text-muted-foreground px-5 pb-4 text-sm">{t("aucunResponsable")}</p>
          ) : (
            <div className="relative overflow-x-auto px-2 pb-2">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="text-muted-foreground text-left text-xs">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">{t("responsable")}</th>
                    <th scope="col" className="px-3 py-2 font-medium">{t("colTranches")}</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">{t("colVendus")}</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">{t("colPayes")}</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">{t("colNonPayes")}</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">{t("colRecu")}</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">{t("colAEncaisser")}</th>
                  </tr>
                </thead>
                <tbody className="divide-background divide-y">
                  {responsables.map((r) => (
                    <tr key={r.id} className="align-top">
                      <td className="px-3 py-2.5">
                        <Link href={`/billetterie/billets/${evenement.id}?responsable=${r.id}`} className="block font-medium hover:underline">
                          {r.nom}
                        </Link>
                        {r.telephone ? <span className="text-muted-foreground text-xs">{formaterTelephone(r.telephone)}</span> : null}
                      </td>
                      <td className="px-3 py-2">
                        <span className="flex flex-wrap gap-1">
                          {r.tranches.map((tr) => (
                            <span key={tr.de} className="bg-card tabular inline-flex items-center gap-0.5 rounded-md py-0.5 pr-0.5 pl-2 text-xs">
                              {tr.de === tr.a ? tr.de : `${tr.de}–${tr.a}`}
                              {gererResponsables ? <ReprendreTranche evenementId={evenement.id} personneId={r.id} nom={r.nom} de={tr.de} a={tr.a} /> : <span className="w-1.5" />}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td className="tabular px-3 py-2.5 text-right">
                        {r.vendus} / {r.total}
                      </td>
                      <td className="tabular px-3 py-2.5 text-right">{r.payes}</td>
                      <td className={cn("tabular px-3 py-2.5 text-right", r.consommesNonPayes > 0 && "text-destructive font-semibold")}>{r.consommesNonPayes}</td>
                      <td className="tabular px-3 py-2.5 text-right">{formatAriary(r.recu, { suffix: false })}</td>
                      <td className={cn("tabular px-3 py-2.5 text-right font-medium", r.aEncaisser > 0 && "text-warning")}>
                        {formatAriary(r.aEncaisser, { suffix: false })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
  );
}
