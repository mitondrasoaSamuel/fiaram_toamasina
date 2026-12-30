import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { CalendarDays, ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/ui-kit/empty-state";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PaginationLiens } from "@/components/ui-kit/pagination-liens";
import { paginerTableau, param } from "@/lib/pagination";
import { depuisDateDb } from "@/lib/dates";
import { peut } from "@/modules/auth/permissions";
import { exigerPermissionPage } from "@/modules/auth/session";
import { billetterieService } from "@/modules/billetterie";
import { EvenementFormDialog } from "@/modules/billetterie/ui/evenement-form-dialog";
import { BarreEvenements } from "@/modules/billetterie/ui/barre-evenements";
import { Progression } from "@/modules/billetterie/ui/progression";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("evenements");
  return { title: t("title") };
}

export default async function EvenementsPage({ searchParams }: PageProps<"/billetterie/evenements">) {
  const u = await exigerPermissionPage("billet.lire");
  const sp = await searchParams;
  const archives = param(sp, "archives") === "1";
  const q = param(sp, "q")?.slice(0, 100);
  const [t, tc, format, tous] = await Promise.all([
    getTranslations("evenements"),
    getTranslations("common"),
    getFormatter(),
    billetterieService.listerEvenements({ archives, q }),
  ]);
  const p = paginerTableau(tous, Number(param(sp, "page")) || 1, 10);
  const evenements = p.items;
  const dateLongue = (d: Date) =>
    format.dateTime(new Date(`${depuisDateDb(d)}T12:00:00Z`), { dateStyle: "full", timeZone: "UTC" });

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={peut(u.roles, "billet.evenements.gerer") ? <EvenementFormDialog /> : null}
      />
      <BarreEvenements chemin="/billetterie/evenements" archives={archives} />

      {evenements.length === 0 ? (
        <EmptyState icon={CalendarDays} title={q ? t("aucunResultat", { q }) : t("vide")} description={archives || q ? undefined : t("videAide")} className="py-20" />
      ) : (
        <ul className="grid grid-cols-1 gap-2 px-5 pb-6 sm:px-7">
          {evenements.map((e) => (
            <li key={e.id}>
              <Link
                href={`/billetterie/evenements/${e.id}`}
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
                  <span className="text-muted-foreground block truncate text-xs first-letter:uppercase">{dateLongue(e.date)}</span>
                </span>
                <span className="hidden w-64 shrink-0 md:block">
                  <Progression total={e.total} attribues={e.attribues} payes={e.payes} consommes={e.consommes} />
                  <span className="text-muted-foreground tabular mt-1.5 block text-xs">
                    {t("progression", { attribues: e.attribues, total: e.total, payes: e.payes, consommes: e.consommes })}
                  </span>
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
          chemin="/billetterie/evenements"
          params={{ archives: archives ? "1" : undefined, q }}
          libelleTotal={tc("total", { n: p.total })}
        /> : null}
    </>
  );
}
