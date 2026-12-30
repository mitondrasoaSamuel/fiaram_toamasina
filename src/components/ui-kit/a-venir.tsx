import { getTranslations } from "next-intl/server";
import { Construction } from "lucide-react";
import { EmptyState } from "./empty-state";
import { PageHeader } from "./page-header";
import type { NavCle } from "@/components/app-shell/nav";

/** Page d'un module livré dans une phase ultérieure. */
export async function AVenir({ cle, phase }: { cle: NavCle; phase: number }) {
  const [t, tc] = await Promise.all([getTranslations("nav"), getTranslations("common")]);
  return (
    <>
      <PageHeader title={t(cle)} />
      <EmptyState icon={Construction} title={tc("comingSoon")} description={tc("phase", { n: phase })} className="py-20" />
    </>
  );
}
