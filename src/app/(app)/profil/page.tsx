import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui-kit/page-header";
import { formaterTelephone } from "@/modules/auth/identifiant";
import { exigerUtilisateur } from "@/modules/auth/session";
import { ChangerMotDePasseForm } from "@/modules/auth/ui/changer-mot-de-passe-form";
import { PhotoProfil } from "@/modules/auth/ui/photo-profil";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("profil");
  return { title: t("title") };
}

export default async function ProfilPage() {
  const u = await exigerUtilisateur();
  const [t, tu, tRoles] = await Promise.all([
    getTranslations("profil"),
    getTranslations("utilisateurs"),
    getTranslations("roles"),
  ]);
  const lignes: [string, React.ReactNode][] = [
    [tu("nom"), u.nom],
    [tu("email"), u.email ?? "—"],
    [tu("telephone"), formaterTelephone(u.telephone) || "—"],
    [
      tu("roles"),
      <span key="r" className="flex flex-wrap gap-1">
        {u.roles.map((r) => (
          <Badge key={r} variant="secondary">
            {tRoles(r)}
          </Badge>
        ))}
      </span>,
    ],
  ];
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <div className="grid grid-cols-1 gap-8 p-5 sm:p-7">
        <section className="grid gap-3">
          <h2 className="text-[15px] font-semibold">{t("photo")}</h2>
          <PhotoProfil photo={u.photo} />
        </section>
        <dl className="bg-muted/50 divide-background grid max-w-2xl divide-y rounded-xl">
          {lignes.map(([l, v]) => (
            <div key={l} className="grid grid-cols-1 gap-1 px-5 py-3 sm:grid-cols-[160px_minmax(0,1fr)]">
              <dt className="text-muted-foreground text-sm">{l}</dt>
              <dd className="text-sm">{v}</dd>
            </div>
          ))}
        </dl>
        <section className="grid gap-4">
          <h2 className="text-[15px] font-semibold">{t("changer")}</h2>
          <ChangerMotDePasseForm />
        </section>
      </div>
    </>
  );
}
