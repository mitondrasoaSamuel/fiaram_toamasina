import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Banknote, CalendarDays, ChevronRight, CircleDollarSign, Hourglass, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardBanner } from "@/components/ui-kit/dashboard-banner";
import { EmptyState } from "@/components/ui-kit/empty-state";
import { Panel } from "@/components/ui-kit/panel";
import { depuisDateDb } from "@/lib/dates";
import { formatAriary } from "@/lib/money";
import { param } from "@/lib/pagination";
import { exigerPermissionPage } from "@/modules/auth/session";
import { billetterieService } from "@/modules/billetterie";
import { Progression } from "@/modules/billetterie/ui/progression";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("billetterie") };
}

export default async function BilletterieDashboard({ searchParams }: PageProps<"/billetterie">) {
  await exigerPermissionPage("billet.lire");
  const sp = await searchParams;
  // Ancien tableau de bord centré sur un événement.
  const ancien = param(sp, "evenement");
  if (ancien && /^[\w-]{1,40}$/.test(ancien)) redirect(`/billetterie/evenements/${ancien}`);

  const [t, tNav, tEv, bord] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("nav"),
    getTranslations("evenements"),
    billetterieService.tableauDeBord(),
  ]);

  if (bord.evenements.length === 0) {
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

  return (
    <div className="grid grid-cols-1 gap-5 p-3 sm:p-5">
      <DashboardBanner
        salutation={t("billetterieGlobale")}
        sousTitre={t("evenementsEnCours", { n: bord.evenements.length })}
        stats={[
          { label: t("argentRecu"), valeur: formatAriary(bord.recu), icon: Banknote, ton: "positif" },
          { label: t("resteAEncaisser"), valeur: formatAriary(bord.resteAEncaisser), icon: Hourglass },
          { label: t("billetsPayes"), valeur: `${bord.payes} / ${bord.attribues}`, icon: CircleDollarSign },
          { label: tEv("consommes"), valeur: `${bord.consommes} / ${bord.attribues}`, icon: Ticket },
        ]}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-1 content-start gap-5">
          <section className="bg-muted/60 grid gap-3 rounded-2xl px-5 py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[15px] font-semibold">{tEv("attribues")}</h2>
              <span className="text-muted-foreground tabular text-sm">
                {tEv("progression", { attribues: bord.attribues, total: bord.total, payes: bord.payes, consommes: bord.consommes })}
              </span>
            </div>
            <Progression total={bord.total} attribues={bord.attribues} payes={bord.payes} consommes={bord.consommes} />
            <p className="text-muted-foreground tabular text-sm">
              {tEv("restants")} : <span className="text-foreground font-medium">{bord.restants}</span>
            </p>
          </section>
          <Panel
            title={t("evenements")}
            actions={
              <Link href="/billetterie/evenements" className="text-primary text-sm font-medium hover:underline">
                {t("voirEvenements")}
              </Link>
            }
          >
            <ul className="grid gap-0.5 px-2 pb-2">
              {bord.evenements.map((e) => (
                <li key={e.id}>
                  <Link href={`/billetterie/evenements/${e.id}`} className="hover:bg-card/60 flex items-center gap-3 rounded-lg px-3 py-2 transition-colors">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{e.libelle}</span>
                      <span className="text-muted-foreground tabular block text-xs">
                        {depuisDateDb(e.date).split("-").reverse().join("/")} · {e.attribues} / {e.total} · {formatAriary(e.recu)}
                      </span>
                    </span>
                    <ChevronRight className="text-muted-foreground size-4" />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="grid grid-cols-1 content-start gap-5">
          <Panel title={tEv("nonVerse")}>
            <p className="tabular px-5 pb-2 text-2xl font-semibold">{formatAriary(bord.nonVerse)}</p>
            <p className="text-muted-foreground px-5 pb-4 text-sm">{t("nonVerseAide")}</p>
          </Panel>
          {bord.nonVerseClos > 0 ? (
            <Panel title={t("nonVerseClos")}>
              <p className="tabular px-5 pb-2 text-2xl font-semibold">{formatAriary(bord.nonVerseClos)}</p>
              <p className="text-muted-foreground px-5 pb-4 text-sm">{t("nonVerseClosAide")}</p>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
