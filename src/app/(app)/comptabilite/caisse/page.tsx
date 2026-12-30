import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui-kit/empty-state";
import { FiltreDate } from "@/components/ui-kit/filtre-date";
import { FiltreSelect } from "@/components/ui-kit/filtre-select";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PaginationLiens } from "@/components/ui-kit/pagination-liens";
import { aujourdhui, depuisDateDb } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatAriary } from "@/lib/money";
import { cn } from "@/lib/utils";
import { peut } from "@/modules/auth/permissions";
import { exigerPermissionPage } from "@/modules/auth/session";
import { comptaService } from "@/modules/comptabilite";
import { lireFiltresCaisse, paramsFiltres } from "@/modules/comptabilite/filtres";
import { AnnulerOperation } from "@/modules/comptabilite/ui/annuler-operation";
import { DetailOperationProvider, LigneOperation, type DetailOperation } from "@/modules/comptabilite/ui/detail-operation";
import { ExportMenu } from "@/modules/comptabilite/ui/export-menu";
import { FiltrePersonne } from "@/modules/comptabilite/ui/filtre-personne";
import { OperationFormDialog } from "@/modules/comptabilite/ui/operation-form-dialog";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("caisse");
  return { title: t("title") };
}

export default async function CaissePage({ searchParams }: PageProps<"/comptabilite/caisse">) {
  const u = await exigerPermissionPage("compta.lire");
  const sp = await searchParams;
  const f = lireFiltresCaisse(sp);
  const [t, tc, format, liste, solde, motifs, tousMotifs, personneFiltre] = await Promise.all([
    getTranslations("caisse"),
    getTranslations("common"),
    getFormatter(),
    comptaService.lister(f),
    comptaService.solde(),
    comptaService.motifsActifs(),
    db.motif.findMany({ select: { id: true, libelle: true }, orderBy: { libelle: "asc" } }),
    f.personneId ? db.personne.findUnique({ where: { id: f.personneId }, select: { id: true, nom: true } }) : null,
  ]);
  const premiere = await db.operation.findFirst({ orderBy: { date: "asc" }, select: { date: true } });
  const premiereAnnee = Number((premiere ? depuisDateDb(premiere.date) : aujourdhui()).slice(0, 4));
  const peutE = peut(u.roles, "compta.encaisser");
  const peutD = peut(u.roles, "compta.decaisser");
  const peutAnnuler = peut(u.roles, "compta.annuler");
  const params = paramsFiltres(sp);
  const moment = (d: Date) => format.dateTime(d, { dateStyle: "medium", timeStyle: "short", timeZone: "Indian/Antananarivo" });
  type Ligne = (typeof liste.items)[number];
  /** Données du détail (double-clic), formatées ici dans la langue de l'utilisateur. */
  const detail = (o: Ligne): DetailOperation => ({
    id: o.id,
    numero: o.numero,
    type: o.type,
    date: format.dateTime(new Date(`${depuisDateDb(o.date)}T12:00:00Z`), { dateStyle: "full", timeZone: "UTC" }),
    montant: formatAriary(o.montant),
    soldeApres: formatAriary(o.soldeApres),
    antony: o.motif.libelle,
    personne: o.personne?.nom ?? null,
    origine: o.origine === "IMPORT" ? t("origineImport") : o.origine === "VERSEMENT_BILLETTERIE" ? t("origineVersement") : null,
    fanamarinana: o.fanamarinana,
    signature: o.signature ? { nom: o.signature.nomSignataire, le: moment(o.signature.signeeAt) } : null,
    creePar: o.creePar.nom,
    creeLe: moment(o.creeAt),
    annulation: o.annuleeAt ? { le: format.dateTime(o.annuleeAt, { dateStyle: "short" }), par: o.annuleePar?.nom ?? "—", motif: o.motifAnnulation ?? "" } : null,
  });
  const dateCourte = (d: Date) => format.dateTime(new Date(`${depuisDateDb(d)}T12:00:00Z`), { dateStyle: "short", timeZone: "UTC" });

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <>
            {peut(u.roles, "compta.exporter") ? <ExportMenu params={params} aujourdhui={aujourdhui()} premiereAnnee={premiereAnnee} /> : null}
            {peutE || peutD ? (
              <OperationFormDialog
                motifs={motifs}
                aujourdhui={aujourdhui()}
                soldeTexte={formatAriary(solde)}
                peutEncaisser={peutE}
                peutDecaisser={peutD}
                peutCreerPersonne={peut(u.roles, "personnes.ecrire")}
              />
            ) : null}
          </>
        }
      />

      <dl className="grid grid-cols-1 gap-2 px-5 pb-4 sm:grid-cols-3 sm:px-7">
        {[
          { label: t("soldeActuel"), valeur: solde, icon: Wallet, ton: "" },
          { label: t("totalE"), valeur: liste.totaux.encaissements, icon: ArrowDownLeft, ton: "text-success" },
          { label: t("totalD"), valeur: liste.totaux.decaissements, icon: ArrowUpRight, ton: "text-destructive" },
        ].map((s) => (
          <div key={s.label} className="bg-muted/60 flex items-center gap-3 rounded-xl px-4 py-3">
            <s.icon className={cn("text-muted-foreground size-4", s.ton)} />
            <dt className="text-muted-foreground text-sm">{s.label}</dt>
            <dd className={cn("tabular ml-auto text-base font-semibold", s.ton)}>{formatAriary(s.valeur)}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-col gap-2 px-5 pb-4 sm:flex-row sm:flex-wrap sm:items-center sm:px-7">
        <FiltreSelect
          cle="periode"
          label={t("periode")}
          defaut="mois"
          options={[
            { value: "jour", label: t("aujourdhui") },
            { value: "mois", label: t("mois") },
            { value: "annee", label: t("annee") },
            { value: "tout", label: t("tout") },
            { value: "perso", label: t("perso") },
          ]}
        />
        {f.periode === "perso" ? (
          <>
            <FiltreDate cle="du" label={t("du")} />
            <FiltreDate cle="au" label={t("au")} />
          </>
        ) : null}
        <FiltreSelect
          cle="type"
          label={t("type")}
          libelleTous={t("tousTypes")}
          options={[
            { value: "E", label: t("encaissementCourt") },
            { value: "D", label: t("decaissementCourt") },
          ]}
        />
        <FiltreSelect
          cle="motif"
          label={t("antony")}
          libelleTous={t("tousAntony")}
          options={tousMotifs.map((m) => ({ value: String(m.id), label: m.libelle }))}
        />
        <FiltrePersonne actuelle={personneFiltre} libelleVide={t("toutePersonne")} />
        <FiltreSelect
          cle="annulees"
          label={t("annulees")}
          defaut="masquer"
          options={[
            { value: "masquer", label: t("annuleesMasquer") },
            { value: "afficher", label: t("annuleesAfficher") },
            { value: "seules", label: t("annuleesSeules") },
          ]}
        />
      </div>

      {liste.items.length === 0 ? (
        <EmptyState icon={Wallet} title={t("vide")} className="py-20" />
      ) : (
        <>
          <DetailOperationProvider>
          {/* Téléphone : une carte par opération */}
          <ul className="divide-y md:hidden">
            {liste.items.map((o) => {
              const annulee = !!o.annuleeAt;
              return (
                <LigneOperation key={o.id} as="li" detail={detail(o)} className={cn("flex gap-3 px-5 py-3", annulee && "bg-muted/40")}>
                  <Badge
                    variant="outline"
                    className={cn(
                      "mt-0.5 w-7 shrink-0 justify-center",
                      o.type === "E" ? "border-success/40 text-success" : "border-destructive/40 text-destructive",
                    )}
                  >
                    {o.type}
                  </Badge>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className={cn("truncate text-sm font-medium", annulee && "text-muted-foreground line-through")}>{o.motif.libelle}</span>
                      <span
                        className={cn(
                          "tabular shrink-0 text-sm font-semibold",
                          o.type === "E" ? "text-success" : "text-destructive",
                          annulee && "text-muted-foreground line-through",
                        )}
                      >
                        {o.type === "E" ? "+" : "−"}
                        {formatAriary(o.montant, { suffix: false })}
                      </span>
                    </div>
                    <div className="text-muted-foreground flex items-baseline justify-between gap-3 text-xs">
                      <span className="truncate">
                        {dateCourte(o.date)} · n° {o.numero}
                        {o.personne ? ` · ${o.personne.nom}` : ""}
                      </span>
                      <span className="tabular shrink-0">
                        {t("volaSisa")} {formatAriary(o.soldeApres, { suffix: false })}
                      </span>
                    </div>
                    {o.signature || o.fanamarinana ? (
                      <p className="text-muted-foreground mt-1 truncate text-xs">
                        {[o.signature?.nomSignataire, o.fanamarinana].filter(Boolean).join(" — ")}
                      </p>
                    ) : null}
                    {annulee ? (
                      <p className="text-destructive mt-1 text-xs">
                        {t("annuleeLe", {
                          date: format.dateTime(o.annuleeAt!, { dateStyle: "short" }),
                          nom: o.annuleePar?.nom ?? "—",
                          motif: o.motifAnnulation ?? "",
                        })}
                      </p>
                    ) : null}
                  </div>
                  {peutAnnuler && !annulee && o.origine !== "VERSEMENT_BILLETTERIE" ? (
                    <div className="-mr-2 shrink-0">
                      <AnnulerOperation id={o.id} numero={o.numero} />
                    </div>
                  ) : null}
                </LigneOperation>
              );
            })}
          </ul>

          <div className="relative hidden overflow-x-auto md:block">
            <table className="w-full min-w-[920px] text-sm">
              <caption className="sr-only">{t("title")}</caption>
              <thead className="text-muted-foreground border-y text-left text-xs font-medium">
                <tr>
                  <th scope="col" className="px-5 py-2.5 font-medium sm:pl-7">{t("date")}</th>
                  <th scope="col" className="px-2 py-2.5 text-center font-medium">{t("type")}</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">{t("volaMivoaka")}</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">{t("volaMiditra")}</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">{t("antony")}</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">{t("volaSisa")}</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">{t("fanamarinana")}</th>
                  {peutAnnuler ? <th scope="col" className="w-12 pr-5 sm:pr-7"><span className="sr-only">{tc("actions")}</span></th> : null}
                </tr>
              </thead>
              <tbody className="divide-y">
                {liste.items.map((o) => {
                  const annulee = !!o.annuleeAt;
                  const barre = annulee && "text-muted-foreground line-through decoration-1";
                  return (
                    <LigneOperation key={o.id} detail={detail(o)} className={cn("align-top", annulee && "bg-muted/40")}>
                      <td className="px-5 py-3 sm:pl-7">
                        <span className={cn("tabular", barre)}>{dateCourte(o.date)}</span>
                        <span className="text-muted-foreground block text-xs">n° {o.numero}</span>
                      </td>
                      <td className="px-2 py-3 text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "w-7 justify-center",
                            o.type === "E" ? "border-success/40 text-success" : "border-destructive/40 text-destructive",
                          )}
                        >
                          {o.type}
                        </Badge>
                      </td>
                      <td className={cn("tabular px-3 py-3 text-right", o.type === "D" && "text-destructive", barre)}>
                        {o.type === "D" ? formatAriary(o.montant, { suffix: false }) : ""}
                      </td>
                      <td className={cn("tabular px-3 py-3 text-right", o.type === "E" && "text-success", barre)}>
                        {o.type === "E" ? formatAriary(o.montant, { suffix: false }) : ""}
                      </td>
                      <td className="max-w-56 px-3 py-3">
                        <span className={cn("block truncate font-medium", barre)}>{o.motif.libelle}</span>
                        {o.personne ? <span className="text-muted-foreground block truncate text-xs">{o.personne.nom}</span> : null}
                        {o.origine !== "SAISIE" ? (
                          <span className="text-muted-foreground block text-xs italic">
                            {o.origine === "IMPORT" ? t("origineImport") : t("origineVersement")}
                          </span>
                        ) : null}
                      </td>
                      <td className="tabular px-3 py-3 text-right font-medium">{formatAriary(o.soldeApres, { suffix: false })}</td>
                      <td className="max-w-72 px-3 py-3">
                        <div className="flex items-start gap-2.5">
                          {o.signature ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={`/api/fichiers/signatures/${o.id}`}
                              alt={`${t("signature")} : ${o.signature.nomSignataire}`}
                              className="h-9 w-[108px] shrink-0 rounded border bg-white object-contain"
                              loading="lazy"
                            />
                          ) : null}
                          <div className="min-w-0 text-xs">
                            {o.signature ? <p className="font-medium">{o.signature.nomSignataire}</p> : null}
                            {o.fanamarinana ? <p className="text-muted-foreground line-clamp-2 whitespace-pre-line">{o.fanamarinana}</p> : null}
                            {annulee ? (
                              <p className="text-destructive mt-0.5">
                                {t("annuleeLe", {
                                  date: format.dateTime(o.annuleeAt!, { dateStyle: "short" }),
                                  nom: o.annuleePar?.nom ?? "—",
                                  motif: o.motifAnnulation ?? "",
                                })}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      {peutAnnuler ? (
                        <td className="pr-5 py-2 text-right sm:pr-7">
                          {!annulee && o.origine !== "VERSEMENT_BILLETTERIE" ? <AnnulerOperation id={o.id} numero={o.numero} /> : null}
                        </td>
                      ) : null}
                    </LigneOperation>
                  );
                })}
              </tbody>
            </table>
          </div>
          </DetailOperationProvider>
          <PaginationLiens
            page={liste.page}
            pages={liste.pages}
            chemin="/comptabilite/caisse"
            params={params}
            libelleTotal={tc("total", { n: liste.total })}
          />
        </>
      )}
    </>
  );
}
