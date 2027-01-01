import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Banknote, CalendarDays, ChevronRight, CircleDollarSign, Hourglass, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardBanner } from "@/components/ui-kit/dashboard-banner";
import { EmptyState } from "@/components/ui-kit/empty-state";
import { Panel } from "@/components/ui-kit/panel";
import { depuisDateDb } from "@/lib/dates";
import { formatAriary } from "@/lib/money";
import { param } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import { peut } from "@/modules/auth/permissions";
import { exigerPermissionPage } from "@/modules/auth/session";
import { billetterieService } from "@/modules/billetterie";
import { VerserBouton } from "@/modules/billetterie/ui/evenement-outils";
import { Progression } from "@/modules/billetterie/ui/progression";
import { TableauParType } from "@/modules/billetterie/ui/tableau-par-type";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("billetterie") };
}

export default async function BilletterieDashboard({ searchParams }: PageProps<"/billetterie">) {
  const u = await exigerPermissionPage("billet.lire");
  const sp = await searchParams;
  const [t, tNav, tEv, format, evenements] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("nav"),
    getTranslations("evenements"),
    getFormatter(),
    billetterieService.listerEvenements(),
  ]);
  const dateLongue = (d: Date) => format.dateTime(new Date(`${depuisDateDb(d)}T12:00:00Z`), { dateStyle: "full", timeZone: "UTC" });

  const choisi = evenements.find((e) => e.id === param(sp, "evenement")) ?? evenements[0];
  if (!choisi) {
    return (
      <div className="p-3 sm:p-5">
        <EmptyState
          icon={CalendarDays}
          title={tEv("vide")}
          description={tEv("videAide")}
          action={
            <Button asChild>
              <Link href="/billetterie/evenements">{tNav("evenements")}</Link>
            </Button>
          }
          className="py-24"
        />
      </div>
    );
  }
  const st = await billetterieService.statistiques(choisi.id);

  return (
    <div className="grid grid-cols-1 gap-5 p-3 sm:p-5">
      <DashboardBanner
        salutation={choisi.libelle}
        sousTitre={dateLongue(choisi.date)}
        stats={[
          { label: t("argentRecu"), valeur: formatAriary(st.recu), icon: Banknote, ton: "positif" },
          { label: t("resteAEncaisser"), valeur: formatAriary(st.resteAEncaisser), icon: Hourglass },
          { label: t("billetsPayes"), valeur: `${st.payes} / ${st.attribues}`, icon: CircleDollarSign },
          { label: tEv("consommes"), valeur: `${st.consommes} / ${st.attribues}`, icon: Ticket },
        ]}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-1 content-start gap-5">
          <section className="bg-muted/60 grid gap-3 rounded-2xl px-5 py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[15px] font-semibold">{tEv("attribues")}</h2>
              <span className="text-muted-foreground tabular text-sm">
                {tEv("progression", { attribues: st.attribues, total: st.total, payes: st.payes, consommes: st.consommes })}
              </span>
            </div>
            <Progression total={st.total} attribues={st.attribues} payes={st.payes} consommes={st.consommes} />
            <p className="text-muted-foreground tabular text-sm">
              {tEv("restants")} : <span className="text-foreground font-medium">{st.restants}</span>
            </p>
          </section>
          <Panel
            title={tEv("parType")}
            actions={
              <Link href={`/billetterie/billets/${choisi.id}`} className="text-primary text-sm font-medium hover:underline">
                {tEv("voirBillets")}
              </Link>
            }
          >
            <TableauParType lignes={st.parType} />
          </Panel>
        </div>

        <div className="grid grid-cols-1 content-start gap-5">
          <Panel
            title={tEv("nonVerse")}
            actions={
              peut(u.roles, "billet.verser") ? (
                <VerserBouton evenementId={choisi.id} montant={st.nonVerse} montantTexte={formatAriary(st.nonVerse)} nb={st.nbNonVerses} />
              ) : null
            }
          >
            <p className="tabular px-5 pb-4 text-2xl font-semibold">{formatAriary(st.nonVerse)}</p>
          </Panel>
          <Panel title={t("evenements")}>
            <ul className="grid gap-0.5 px-2 pb-2">
              {evenements.slice(0, 8).map((e) => (
                <li key={e.id}>
                  <Link
                    href={`/billetterie?evenement=${e.id}`}
                    aria-current={e.id === choisi.id ? "true" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 transition-colors",
                      e.id === choisi.id ? "bg-card" : "hover:bg-card/60",
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{e.libelle}</span>
                      <span className="text-muted-foreground tabular block text-xs">
                        {depuisDateDb(e.date).split("-").reverse().join("/")} · {e.attribues} / {e.total}
                      </span>
                    </span>
                    <ChevronRight className="text-muted-foreground size-4" />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
