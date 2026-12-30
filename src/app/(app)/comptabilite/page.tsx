import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowDownLeft, ArrowUpRight, CalendarDays, ListOrdered, Wallet } from "lucide-react";
import { DashboardBanner } from "@/components/ui-kit/dashboard-banner";
import { EmptyState } from "@/components/ui-kit/empty-state";
import { Panel } from "@/components/ui-kit/panel";
import { db } from "@/lib/db";
import { aujourdhui, bornesPeriode, depuisDateDb, lirePeriode, PERIODES } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { formatAriary } from "@/lib/money";
import { peut } from "@/modules/auth/permissions";
import { exigerPermissionPage } from "@/modules/auth/session";
import { billetterieService } from "@/modules/billetterie";
import { comptaRepository } from "@/modules/comptabilite/repository";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("comptabilite") };
}

const LIBELLE_PERIODE = { jour: "aujourdhui", mois: "mois", annee: "annee", tout: "tout" } as const;

export default async function ComptabiliteDashboard({ searchParams }: PageProps<"/comptabilite">) {
  const u = await exigerPermissionPage("compta.lire");
  const periode = lirePeriode((await searchParams).periode);
  const { du, au } = bornesPeriode(periode);
  const [t, tNav, format, solde, totaux, dernieres, evenements] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("nav"),
    getFormatter(),
    comptaRepository.solde(db),
    comptaRepository.totaux(db, du, au),
    db.operation.findMany({
      where: { annuleeAt: null },
      orderBy: [{ creeAt: "desc" }],
      take: 6,
      select: { id: true, numero: true, date: true, type: true, montant: true, motif: { select: { libelle: true } }, personne: { select: { nom: true } } },
    }),
    peut(u.roles, "billet.lire") ? billetterieService.listerEvenements() : null,
  ]);
  // Événements à venir (aujourd'hui compris), les plus proches d'abord.
  const jour = aujourdhui();
  const aVenir = evenements
    ? evenements.filter((e) => depuisDateDb(e.date) >= jour).sort((a, b) => +a.date - +b.date).slice(0, 5)
    : null;

  return (
    <div className="grid grid-cols-1 gap-6 p-3 sm:p-5">
      <DashboardBanner
        salutation={tNav("comptabilite")}
        sousTitre={format.dateTime(new Date(), { dateStyle: "full", timeZone: "Indian/Antananarivo" })}
        periodes={PERIODES.map((p) => ({
          href: `/comptabilite?periode=${p}`,
          label: t(LIBELLE_PERIODE[p]),
          actif: p === periode,
        }))}
        stats={[
          { label: t("soldeCaisse"), valeur: formatAriary(solde), icon: Wallet },
          { label: t("encaissements"), valeur: formatAriary(totaux.encaissements), icon: ArrowDownLeft, ton: "positif" },
          { label: t("decaissements"), valeur: formatAriary(totaux.decaissements), icon: ArrowUpRight, ton: "negatif" },
          { label: t("operations"), valeur: String(totaux.nombre), icon: ListOrdered },
        ]}
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel
          title={t("dernieresOperations")}
          actions={
            <Link href="/comptabilite/caisse" className="text-primary text-sm font-medium hover:underline">
              {t("voirCaisse")}
            </Link>
          }
        >
          {dernieres.length === 0 ? (
            <EmptyState icon={Wallet} title={t("aucuneOperation")} />
          ) : (
            <ul className="divide-background divide-y px-5 pb-3">
              {dernieres.map((o) => (
                <li key={o.id} className="flex items-center gap-3 py-2.5">
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-full",
                      o.type === "E" ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive",
                    )}
                  >
                    {o.type === "E" ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{o.motif.libelle}</span>
                    <span className="text-muted-foreground block truncate text-xs">
                      {format.dateTime(new Date(`${depuisDateDb(o.date)}T12:00:00Z`), { dateStyle: "medium", timeZone: "UTC" })}
                      {o.personne ? ` · ${o.personne.nom}` : ""}
                    </span>
                  </span>
                  <span className={cn("tabular text-sm font-semibold", o.type === "E" ? "text-success" : "text-destructive")}>
                    {o.type === "E" ? "+" : "−"}
                    {formatAriary(o.montant)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        {aVenir ? (
          <Panel
            title={t("evenements")}
            actions={
              <Link href="/billetterie/evenements" className="text-primary text-sm font-medium hover:underline">
                {t("voirEvenements")}
              </Link>
            }
          >
            {aVenir.length === 0 ? (
              <EmptyState icon={CalendarDays} title={t("aucunEvenement")} />
            ) : (
              <ul className="divide-background divide-y px-5 pb-3">
                {aVenir.map((e) => (
                  <li key={e.id}>
                    <Link href={`/billetterie/evenements/${e.id}`} className="group flex items-center gap-3 py-2.5">
                      <span className="bg-card text-brand grid size-9 shrink-0 place-items-center rounded-lg text-center leading-none">
                        <span className="tabular text-sm font-semibold">{depuisDateDb(e.date).slice(8, 10)}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium group-hover:underline">{e.libelle}</span>
                        <span className="text-muted-foreground block truncate text-xs">
                          {format.dateTime(new Date(`${depuisDateDb(e.date)}T12:00:00Z`), { dateStyle: "medium", timeZone: "UTC" })}
                        </span>
                      </span>
                      <span className="text-muted-foreground tabular shrink-0 text-xs">
                        {e.attribues} / {e.total}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        ) : null}
      </div>
    </div>
  );
}
