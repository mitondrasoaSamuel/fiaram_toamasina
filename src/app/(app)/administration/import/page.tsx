import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui-kit/page-header";
import { Panel } from "@/components/ui-kit/panel";
import { PaginationLiens } from "@/components/ui-kit/pagination-liens";
import { paginerTableau, param } from "@/lib/pagination";
import { peut } from "@/modules/auth/permissions";
import { exigerPermissionPage } from "@/modules/auth/session";
import { ImportAssistant } from "@/modules/administration/import/ui/import-assistant";
import { dossierInscriptible, listerSauvegardes } from "@/modules/administration/sauvegardes/service";
import { SauvegarderBouton } from "@/modules/administration/sauvegardes/ui/sauvegarder-bouton";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("import") };
}

const taille = (o: number) => (o < 1024 * 1024 ? `${Math.max(1, Math.round(o / 1024))} Ko` : `${(o / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`);
const PAGE_SAUVEGARDES = 5;

export default async function ImportPage({ searchParams }: PageProps<"/administration/import">) {
  const u = await exigerPermissionPage("admin.import");
  const sauvegardes = peut(u.roles, "admin.sauvegardes");
  const sp = await searchParams;
  const [t, tc, format, fichiers, dumpOk] = await Promise.all([
    getTranslations("import"),
    getTranslations("common"),
    getFormatter(),
    sauvegardes ? listerSauvegardes() : [],
    sauvegardes ? dossierInscriptible() : false,
  ]);
  const page = paginerTableau(fichiers, Number(param(sp, "page")) || 1, PAGE_SAUVEGARDES);

  return (
    <div className="pb-8">
      <PageHeader title={t("title")} description={t("description")} />
      <div className="grid grid-cols-1 gap-8 px-5 sm:px-7">
        <section aria-labelledby="titre-import" className="grid grid-cols-1 gap-3">
          <h2 id="titre-import" className="text-[15px] font-semibold">
            {t("importTitre")}
          </h2>
          <ImportAssistant />
        </section>

        {sauvegardes ? (
          <Panel
            title={t("sauvegardesTitre")}
            actions={
              <div className="flex flex-wrap gap-2">
                <Button asChild>
                  <a href="/api/administration/base" download>
                    <Download />
                    {t("telechargerBase")}
                  </a>
                </Button>
                {dumpOk ? <SauvegarderBouton /> : null}
              </div>
            }
          >
            <div className="grid grid-cols-1 gap-3 px-5 pb-5">
              <p className="text-muted-foreground max-w-3xl text-sm">{dumpOk ? t("sauvegardesAide") : t("sauvegardesAideSansDump")}</p>
              {fichiers.length === 0 ? (
                <p className="text-muted-foreground text-sm">{t("aucuneSauvegarde")}</p>
              ) : (
                <>
                  <ul className="bg-card divide-y rounded-xl">
                    {page.items.map((f) => (
                      <li key={f.nom} className="flex items-center gap-3 px-3.5 py-2">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-mono text-[13px]">{f.nom}</span>
                          <span className="text-muted-foreground tabular block text-xs">
                            {format.dateTime(f.date, { dateStyle: "full", timeStyle: "short", timeZone: "Indian/Antananarivo" })} · {taille(f.taille)}
                          </span>
                        </span>
                        <Button asChild variant="ghost" size="icon" aria-label={`${t("telecharger")} ${f.nom}`} title={t("telecharger")}>
                          <a href={`/api/administration/sauvegardes/${encodeURIComponent(f.nom)}`} download>
                            <Download />
                          </a>
                        </Button>
                      </li>
                    ))}
                  </ul>
                  <PaginationLiens
                    page={page.page}
                    pages={page.pages}
                    total={page.total}
                    chemin="/administration/import"
                    params={{}}
                    libelleTotal={tc("total", { n: page.total })}
                  />
                </>
              )}
            </div>
          </Panel>
        ) : null}
      </div>
    </div>
  );
}
