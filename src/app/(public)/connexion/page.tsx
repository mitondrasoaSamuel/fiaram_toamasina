import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/components/auth-card";
import { ConnexionForm } from "@/modules/auth/ui/connexion-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("title") };
}

export default async function ConnexionPage() {
  const t = await getTranslations("auth");
  return (
    <AuthCard title={t("title")} description={t("subtitle")}>
      <ConnexionForm />
    </AuthCard>
  );
}
