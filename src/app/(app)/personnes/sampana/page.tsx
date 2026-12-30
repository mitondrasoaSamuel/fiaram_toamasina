import type { Metadata } from "next";
import { PaginationLiens } from "@/components/ui-kit/pagination-liens";
import { paginerTableau, param } from "@/lib/pagination";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui-kit/page-header";
import { exigerPermissionPage } from "@/modules/auth/session";
import { personnesService } from "@/modules/personnes";
import { SampanaGestion } from "@/modules/personnes/ui/sampana-gestion";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sampana");
  return { title: t("title") };
}

export default async function SampanaPage({ searchParams }: PageProps<"/personnes/sampana">) {
  await exigerPermissionPage("personnes.sampana");
  const numeroPage = Number(param(await searchParams, "page")) || 1;
  const [t, sampanaTous, tc] = await Promise.all([getTranslations("sampana"), personnesService.listerSampana(), getTranslations("common")]);
  const p = paginerTableau(sampanaTous, numeroPage);
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <div className="p-5 sm:p-7">
        <SampanaGestion
          sampana={p.items.map((s) => ({ id: s.id, libelle: s.libelle, actif: s.actif, membres: s._count.personnes }))}
        />
      </div>
      {p.pages > 1 ? <PaginationLiens page={p.page} pages={p.pages} chemin="/personnes/sampana" params={{}} libelleTotal={tc("total", { n: p.total })} /> : null}
    </>
  );
}
