import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ChevronRight, LogOut } from "lucide-react";
import { EgliseLogo } from "@/components/brand/eglise-logo";
import { LangueSwitch } from "@/components/app-shell/langue-switch";
import { ICONE_ESPACE } from "@/components/app-shell/nav";
import { lireMarque } from "@/modules/administration/parametres";
import { deconnexionAction } from "@/modules/auth/actions";
import { espacesAccessibles } from "@/modules/auth/permissions";
import { exigerUtilisateur } from "@/modules/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("espace");
  return { title: t("title") };
}

/** « Choisissez votre espace » : grandes lignes cliquables selon les droits. */
export default async function EspacePage() {
  const [u, marque, t, tAuth] = await Promise.all([
    exigerUtilisateur(),
    lireMarque(),
    getTranslations("espace"),
    getTranslations("auth"),
  ]);
  const espaces = espacesAccessibles(u.roles);
  // Sans espace métier mais admin : on va directement à l'administration.
  if (espaces.length === 0 && u.roles.includes("ADMIN")) redirect("/administration/parametres");

  return (
    <div className="bg-canvas relative flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="absolute top-4 right-4">
        <LangueSwitch />
      </div>
      <header className="mb-7 flex flex-col items-center gap-3 text-center">
        <EgliseLogo marque={marque} className="size-12 rounded-xl" />
        <p className="text-foreground text-xl font-semibold tracking-tight">{marque.nomEglise}</p>
      </header>

      <main className="bg-card shadow-float w-full max-w-[520px] rounded-2xl p-2 sm:p-3">
        <div className="px-4 pt-4 pb-3 sm:px-5">
          <h1 className="text-lg font-semibold tracking-tight">{t("title")}</h1>
          <p className="text-muted-foreground mt-1 text-sm">{t("subtitle", { nom: u.nom.split(" ")[0] ?? u.nom })}</p>
        </div>

        {espaces.length === 0 ? (
          <p className="text-muted-foreground px-5 pb-5 text-sm">{t("aucun")}</p>
        ) : (
          <ul className="grid gap-1">
            {espaces.map((e) => {
              const Icone = ICONE_ESPACE[e];
              return (
                <li key={e}>
                  <Link
                    href={`/${e}`}
                    className="group hover:bg-muted focus-visible:ring-ring/50 flex items-center gap-4 rounded-xl px-4 py-4 outline-none focus-visible:ring-3 sm:px-5"
                  >
                    <span className="bg-brand-soft text-brand grid size-12 shrink-0 place-items-center rounded-full">
                      <Icone className="size-[22px]" strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="text-foreground block text-[15px] font-semibold">{t(e)}</span>
                      <span className="text-muted-foreground mt-0.5 block text-sm leading-snug">
                        {t(e === "comptabilite" ? "comptabiliteDesc" : "billetterieDesc")}
                      </span>
                    </span>
                    <ChevronRight className="text-muted-foreground size-5 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-2 flex justify-center px-4 pt-3 pb-2">
          <form action={deconnexionAction}>
            <button type="submit" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm">
              <LogOut className="size-4" /> {tAuth("deconnexion")}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
