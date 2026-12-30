import type { Metadata } from "next";
import { PaginationLiens } from "@/components/ui-kit/pagination-liens";
import { paginerTableau, param } from "@/lib/pagination";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui-kit/page-header";
import { exigerPermissionPage } from "@/modules/auth/session";
import { comptaService } from "@/modules/comptabilite";
import { MotifsGestion } from "@/modules/comptabilite/ui/motifs-gestion";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("antony");
  return { title: t("title") };
}

export default async function AntonyPage({ searchParams }: PageProps<"/comptabilite/antony">) {
  await exigerPermissionPage("compta.motifs.gerer");
  const numeroPage = Number(param(await searchParams, "page")) || 1;
  const [t, motifsTous, tc] = await Promise.all([getTranslations("antony"), comptaService.listerMotifs(), getTranslations("common")]);
  const p = paginerTableau(motifsTous, numeroPage);
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <div className="p-5 sm:p-7">
        <MotifsGestion
          motifs={p.items.map((m) => ({ id: m.id, libelle: m.libelle, actif: m.actif, operations: m._count.operations }))}
        />
      </div>
      {p.pages > 1 ? <PaginationLiens page={p.page} pages={p.pages} chemin="/comptabilite/antony" params={{}} libelleTotal={tc("total", { n: p.total })} /> : null}
    </>
  );
}
