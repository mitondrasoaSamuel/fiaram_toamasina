import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { AlertTriangle, ArrowLeft, Ticket } from "lucide-react";
import { EmptyState } from "@/components/ui-kit/empty-state";
import { FiltreSelect } from "@/components/ui-kit/filtre-select";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PaginationLiens } from "@/components/ui-kit/pagination-liens";
import { Panel } from "@/components/ui-kit/panel";
import { SearchInput } from "@/components/ui-kit/search-input";
import { db } from "@/lib/db";
import { depuisDateDb } from "@/lib/dates";
import { formatAriary } from "@/lib/money";
import { param } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import { formaterTelephone } from "@/modules/auth/identifiant";
import { peut } from "@/modules/auth/permissions";
import type { UtilisateurSession } from "@/modules/auth/service";
import { billetterieService } from "..";
import { FILTRES_STATUT, type FiltreStatut, type Statut } from "../schemas";
import { estConsommeNonPaye } from "../service";
import { AttribuerDialog } from "./attribuer-dialog";
import { TableauParType } from "./tableau-par-type";
import { ArchiverEvenement, VerserBouton } from "./evenement-outils";
import { BilletsPersonneDialog } from "./billets-personne-dialog";
import { ActionsBillet } from "./responsables";

const TON: Record<Statut | "NON_PAYE", string> = {
  DISPONIBLE: "text-muted-foreground",
  RESERVE: "bg-warning-soft text-warning",
  PAYE: "bg-success-soft text-success",
  CONSOMME: "bg-muted text-foreground",
  NON_PAYE: "bg-danger-soft text-destructive",
};

type Evenement = NonNullable<Awaited<ReturnType<typeof billetterieService.obtenirEvenement>>>;

/**
 * Billets d'un événement : billets consommés non payés, responsables
 * (vendeurs) et leurs tranches, recherche, filtres, attribution et actions.
 * Affiché depuis « Billets » ou depuis la fiche de l'événement.
 */
export async function BilletsEvenement({
  u,
  evenement,
  sp,
  chemin,
  retour,
}: {
  u: UtilisateurSession;
  evenement: Evenement;
  sp: Record<string, string | string[] | undefined>;
  chemin: string;
  retour: { href: string; label: string };
}) {
  const [t, tc, tEv, format] = await Promise.all([
    getTranslations("billets"),
    getTranslations("common"),
    getTranslations("evenements"),
    getFormatter(),
  ]);
  const statut = param(sp, "statut");
  const typeId = param(sp, "type");
  const responsableId = param(sp, "responsable");
  const sampanaId = Number(param(sp, "sampana")) || undefined;
  const [liste, st, stock, sampana, responsables] = await Promise.all([
    billetterieService.listerBillets({
      evenementId: evenement.id,
      q: param(sp, "q"),
      typeId: evenement.types.some((x) => x.id === typeId) ? typeId : undefined,
      statut: (FILTRES_STATUT as readonly string[]).includes(statut ?? "") ? (statut as FiltreStatut) : undefined,
      responsableId: responsableId && /^[\w-]{1,40}$/.test(responsableId) ? responsableId : undefined,
      sampanaId,
      page: Number(param(sp, "page")) || 1,
    }),
    billetterieService.statistiques(evenement.id),
    billetterieService.stockParPrix(evenement.id),
    db.sampana.findMany({ where: { actif: true }, orderBy: [{ ordre: "asc" }, { libelle: "asc" }], select: { id: true, libelle: true } }),
    billetterieService.responsables(evenement.id),
  ]);

  const droits = {
    encaisser: peut(u.roles, "billet.encaisser"),
    retirer: peut(u.roles, "billet.retirer"),
    consommer: peut(u.roles, "billet.consommer"),
    reimprimer: peut(u.roles, "billet.reimprimer"),
  };
  const nomType = (x: { libelle: string | null; prix: number }) => (x.libelle ? `${x.libelle} · ${formatAriary(x.prix)}` : formatAriary(x.prix));
  const action = (b: (typeof liste.items)[number]) => ({
    id: b.id,
    numero: b.numero,
    statut: b.statut,
    paye: !!b.payeAt,
    prix: b.type.prix,
    acheteur: b.personne?.nom ?? null,
    responsable: b.responsable?.nom ?? null,
  });

  return (
    <>
      <div className="px-5 pt-5 sm:px-7">
        <Link href={retour.href} className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm transition-colors">
          <ArrowLeft className="size-4" />
          {retour.label}
        </Link>
      </div>
      <PageHeader
        className="pt-3"
        title={evenement.libelle}
        badge={evenement.archiveAt ? tEv("archive") : undefined}
        description={`${t("title")} · ${format.dateTime(new Date(`${depuisDateDb(evenement.date)}T12:00:00Z`), { dateStyle: "full", timeZone: "UTC" })}`}
        actions={
          <>
            {peut(u.roles, "billet.verser") && st.nonVerse > 0 ? (
              <VerserBouton evenementId={evenement.id} montant={st.nonVerse} montantTexte={formatAriary(st.nonVerse)} nb={st.nbNonVerses} nomSuggere={u.nom} />
            ) : null}
            {peut(u.roles, "billet.evenements.gerer") ? (
              <ArchiverEvenement
                id={evenement.id}
                archive={!!evenement.archiveAt}
                montantTexte={formatAriary(st.nonVerse)}
                nb={st.nbNonVerses}
                nomSuggere={u.nom}
              />
            ) : null}
            {peut(u.roles, "billet.attribuer") && !evenement.archiveAt ? (
              <AttribuerDialog
                evenementId={evenement.id}
                types={stock.types}
                prochainNumero={stock.prochainNumero}
                responsables={responsables.map((r) => ({ id: r.id, nom: r.nom }))}
                peutEncaisser={droits.encaisser}
                peutCreerPersonne={peut(u.roles, "personnes.ecrire")}
              />
            ) : null}
          </>
        }
      />

      {evenement.archiveAt ? (
        <div className="grid gap-4 px-5 pb-4 sm:px-7">
          <section className="bg-muted/60 grid grid-cols-2 gap-3 rounded-2xl px-5 py-4 sm:grid-cols-4">
            <p>
              <span className="text-muted-foreground block text-sm">{tEv("recu")}</span>
              <span className="tabular text-lg font-semibold">{formatAriary(st.recu)}</span>
            </p>
            <p>
              <span className="text-muted-foreground block text-sm">{tEv("resteAEncaisser")}</span>
              <span className="tabular text-lg font-semibold">{formatAriary(st.resteAEncaisser)}</span>
            </p>
            <p>
              <span className="text-muted-foreground block text-sm">{tEv("nonVerse")}</span>
              <span className="tabular text-lg font-semibold">{formatAriary(st.nonVerse)}</span>
            </p>
            <p>
              <span className="text-muted-foreground block text-sm">{tEv("consommes")}</span>
              <span className="tabular text-lg font-semibold">{st.consommes} / {st.attribues}</span>
            </p>
          </section>
          <Panel title={tEv("parType")}>
            <TableauParType lignes={st.parType} />
          </Panel>
        </div>
      ) : null}

      {st.consommesNonPayes > 0 ? (
        <div className="px-5 pb-3 sm:px-7">
          <Link
            href={`/billetterie/responsables/${evenement.id}`}
            className="bg-danger-soft/70 text-destructive hover:bg-danger-soft inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors"
          >
            <AlertTriangle className="size-4" />
            {t("aReclamerCourt", { n: st.consommesNonPayes, montant: formatAriary(st.montantConsommesNonPayes) })} →
          </Link>
        </div>
      ) : null}

      <div className="flex flex-col gap-2 px-5 pb-3 sm:flex-row sm:flex-wrap sm:items-center sm:px-7">
        <SearchInput placeholder={t("recherche")} className="sm:w-64" />
        <FiltreSelect cle="type" label={t("type")} libelleTous={t("tousTypes")} options={stock.types.map((x) => ({ value: x.id, label: nomType(x) }))} />
        <FiltreSelect cle="statut" label={t("statut")} libelleTous={t("tousStatuts")} options={FILTRES_STATUT.map((s) => ({ value: s, label: t(s) }))} />
        {responsables.length > 0 ? (
          <FiltreSelect
            recherche
            cle="responsable"
            label={t("responsable")}
            libelleTous={t("tousResponsables")}
            options={[{ value: "aucun", label: t("sansResponsable") }, ...responsables.map((r) => ({ value: r.id, label: r.nom }))]}
          />
        ) : null}
        {sampana.length > 0 ? (
          <FiltreSelect cle="sampana" label="Sampana" libelleTous={t("tousSampana")} options={sampana.map((s) => ({ value: String(s.id), label: s.libelle }))} />
        ) : null}
      </div>

      <p className="text-muted-foreground tabular px-5 pb-3 text-sm sm:px-7">
        {tEv("progression", { attribues: st.attribues, total: st.total, payes: st.payes, consommes: st.consommes })}
      </p>

      {liste.items.length === 0 ? (
        <EmptyState icon={Ticket} title={t("vide")} className="py-16" />
      ) : (
        <>
          <ul className="divide-y border-t">
            {liste.items.map((b) => {
              const nonPaye = estConsommeNonPaye(b);
              return (
                <li key={b.id} className="flex items-center gap-2.5 px-4 py-2.5 sm:gap-4 sm:px-7">
                  <span className="tabular w-9 shrink-0 text-base font-semibold sm:w-12">{b.numero}</span>
                  <span className="text-muted-foreground hidden w-40 shrink-0 truncate text-sm md:block">{nomType(b.type)}</span>
                  <span
                    className={cn("shrink-0 rounded-md px-2 py-0.5 text-center text-xs font-medium whitespace-nowrap sm:min-w-28", nonPaye ? TON.NON_PAYE : TON[b.statut])}
                  >
                    {nonPaye ? t("CONSOMME_NON_PAYE") : t(b.statut)}
                  </span>
                  <span className="min-w-0 flex-1">
                    {b.personne ? (
                      <span className="block truncate text-sm font-medium">{b.personne.nom}</span>
                    ) : (
                      <span className="text-muted-foreground block text-sm">—</span>
                    )}
                    <span className="text-muted-foreground block truncate text-xs">
                      {[
                        b.responsable ? `${t("responsable")} : ${b.responsable.nom}` : null,
                        b.personne?.telephone ? formaterTelephone(b.personne.telephone) : null,
                        ...(b.personne?.sampana.map((s) => s.sampana.libelle) ?? []),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="text-muted-foreground hidden w-28 shrink-0 text-right text-xs lg:block">
                    {b.payeAt ? (b.versementId ? t("verse") : t("nonVerse")) : ""}
                  </span>
                  <span className="flex shrink-0 items-center justify-end gap-1 sm:w-28">
                    {b.personne ? <BilletsPersonneDialog evenementId={evenement.id} personne={{ id: b.personne.id, nom: b.personne.nom }} droits={droits} /> : null}
                    <ActionsBillet evenementId={evenement.id} billet={action(b)} droits={droits} />
                  </span>
                </li>
              );
            })}
          </ul>
          <PaginationLiens
            page={liste.page}
            pages={liste.pages}
            chemin={chemin}
            params={{ q: param(sp, "q"), type: param(sp, "type"), statut: param(sp, "statut"), responsable: responsableId, sampana: param(sp, "sampana") }}
            libelleTotal={tc("total", { n: liste.total })}
          />
        </>
      )}
    </>
  );
}
