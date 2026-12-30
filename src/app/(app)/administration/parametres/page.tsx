import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui-kit/page-header";
import { lireMarque } from "@/modules/administration/parametres";
import { ParametresForm } from "@/modules/administration/parametres/ui/parametres-form";
import { exigerPermissionPage } from "@/modules/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("parametres");
  return { title: t("title") };
}

export default async function ParametresPage() {
  await exigerPermissionPage("admin.parametres");
  const [t, marque] = await Promise.all([getTranslations("parametres"), lireMarque()]);
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <div className="p-5 sm:p-7">
        <ParametresForm marque={marque} />
      </div>
    </>
  );
}
