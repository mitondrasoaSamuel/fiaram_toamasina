import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { exigerPermissionPage } from "@/modules/auth/session";
import { billetterieService } from "@/modules/billetterie";
import { BilletsEvenement } from "@/modules/billetterie/ui/billets-evenement";

export async function generateMetadata({ params }: PageProps<"/billetterie/billets/[id]">): Promise<Metadata> {
  const e = await billetterieService.obtenirEvenement((await params).id.slice(0, 40));
  return { title: e?.libelle ?? "—" };
}

/** Billets d'un événement, ouverts depuis le menu « Billets ». */
export default async function BilletsDeLEvenement({ params, searchParams }: PageProps<"/billetterie/billets/[id]">) {
  const u = await exigerPermissionPage("billet.lire");
  const id = (await params).id.slice(0, 40);
  const [evenement, t] = await Promise.all([billetterieService.obtenirEvenement(id), getTranslations("billets")]);
  if (!evenement) notFound();
  return (
    <BilletsEvenement
      u={u}
      evenement={evenement}
      sp={await searchParams}
      chemin={`/billetterie/billets/${id}`}
      retour={{ href: "/billetterie/billets", label: t("tousLesEvenements") }}
    />
  );
}
