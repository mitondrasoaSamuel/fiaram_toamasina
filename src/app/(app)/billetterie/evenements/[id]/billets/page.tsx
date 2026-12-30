import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { exigerPermissionPage } from "@/modules/auth/session";
import { billetterieService } from "@/modules/billetterie";
import { BilletsEvenement } from "@/modules/billetterie/ui/billets-evenement";

export async function generateMetadata({ params }: PageProps<"/billetterie/evenements/[id]/billets">): Promise<Metadata> {
  const e = await billetterieService.obtenirEvenement((await params).id.slice(0, 40));
  return { title: e?.libelle ?? "—" };
}

/** Billets d'un événement, ouverts depuis sa fiche : on reste dans « Événements ». */
export default async function BilletsDepuisEvenement({ params, searchParams }: PageProps<"/billetterie/evenements/[id]/billets">) {
  const u = await exigerPermissionPage("billet.lire");
  const id = (await params).id.slice(0, 40);
  const evenement = await billetterieService.obtenirEvenement(id);
  if (!evenement) notFound();
  return (
    <BilletsEvenement
      u={u}
      evenement={evenement}
      sp={await searchParams}
      chemin={`/billetterie/evenements/${id}/billets`}
      retour={{ href: `/billetterie/evenements/${id}`, label: evenement.libelle }}
    />
  );
}
