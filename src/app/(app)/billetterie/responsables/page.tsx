import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { CalendarDays, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui-kit/empty-state";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PaginationLiens } from "@/components/ui-kit/pagination-liens";
import { depuisDateDb } from "@/lib/dates";
import { paginerTableau, param } from "@/lib/pagination";
import { exigerPermissionPage } from "@/modules/auth/session";
import { billetterieService } from "@/modules/billetterie";
import { BarreEvenements } from "@/modules/billetterie/ui/barre-evenements";
import { Progression } from "@/modules/billetterie/ui/progression";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("responsables") };
}

/** Responsables et billets non payés : on choisit d'abord l'événement. */
export default async function ResponsablesPage({ searchParams }: PageProps<"/billetterie/responsables">) {
  await exigerPermissionPage("billet.lire");
  const sp = await searchParams;
  const archives = param(sp, "archives") === "1";
  const q = param(sp, "q")?.slice(0, 100);

  const [t, tc, tEv, format, tous] = await Promise.all([
    getTranslations("billets"),
    getTranslations("common"),
    getTranslations("evenements"),
    getFormatter(),
    billetterieService.listerEvenements({ archives, q }),
  ]);
  const p = paginerTableau(tous, Number(param(sp, "page")) || 1, 10);

  return (
    <>
      <PageHeader title={t("responsablesTitre")} description={t("responsablesDescription")} />
      <BarreEvenements chemin="/billetterie/responsables" archives={archives} />
      {p.items.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title={q ? tEv("aucunResultat", { q }) : archives ? tEv("vide") : t("aucunEvenement")}
          description={q || archives ? undefined : t("aucunEvenementAide")}
          action={
            <Button asChild variant="outline">
              <Link href="/billetterie/evenements">{tEv("title")}</Link>
            </Button>
          }
          className="py-20"
        />
      ) : (
        <ul className="grid grid-cols-1 gap-2 px-5 pb-6 sm:px-7">
          {p.items.map((e) => (
            <li key={e.id}>
              <Link
                href={`/billetterie/responsables/${e.id}`}
                className="bg-muted/50 hover:bg-muted group flex items-center gap-4 rounded-xl px-4 py-3.5 transition-colors sm:px-5"
              >
                <span className="bg-card text-brand grid size-11 shrink-0 place-items-center rounded-lg text-center leading-none">
                  <span>
                    <span className="tabular block text-base font-semibold">{depuisDateDb(e.date).slice(8, 10)}</span>
                    <span className="text-muted-foreground block text-[10px]">
                      {format.dateTime(new Date(`${depuisDateDb(e.date)}T12:00:00Z`), { month: "short", timeZone: "UTC" })}
                    </span>
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.libelle}</span>
                  <span className="text-muted-foreground tabular block truncate text-xs">
                    {tEv("progression", { attribues: e.attribues, total: e.total, payes: e.payes, consommes: e.consommes })}
                  </span>
                  {e.consommesNonPayes > 0 ? (
                    <span className="text-destructive tabular mt-0.5 block text-xs font-medium">{t("CONSOMME_NON_PAYE")} : {e.consommesNonPayes}</span>
                  ) : null}
                </span>
                <span className="hidden w-48 shrink-0 md:block">
                  <Progression total={e.total} attribues={e.attribues} payes={e.payes} consommes={e.consommes} />
                </span>
                <ChevronRight className="text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {p.total > 0 ? <PaginationLiens
          page={p.page}
          pages={p.pages}
          chemin="/billetterie/responsables"
          params={{ archives: archives ? "1" : undefined, q }}
          libelleTotal={tc("total", { n: p.total })}
        /> : null}
    </>
  );
}
