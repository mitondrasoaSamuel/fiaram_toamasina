import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/components/auth-card";
import { authService } from "@/modules/auth/session";
import { ReinitialiserForm } from "@/modules/auth/ui/reinitialiser-form";
import { RetourConnexion } from "@/modules/auth/ui/retour-connexion";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("reinitTitre"), referrer: "no-referrer" };
}

export default async function Page({ params }: PageProps<"/reinitialiser/[jeton]">) {
  const { jeton } = await params;
  const t = await getTranslations("auth");
  const valide = jeton.length <= 100 && (await authService.jetonReinitialisationValide(jeton));
  if (!valide) {
    return (
      <AuthCard title={t("reinitTitre")} description={t("lienExpire")}>
        <div className="grid">
          <RetourConnexion label={t("retourConnexion")} />
        </div>
      </AuthCard>
    );
  }
  return (
    <AuthCard title={t("reinitTitre")}>
      <ReinitialiserForm jeton={jeton} />
    </AuthCard>
  );
}
