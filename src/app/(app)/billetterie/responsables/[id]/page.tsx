import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowLeft, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui-kit/page-header";
import { depuisDateDb } from "@/lib/dates";
import { exigerPermissionPage } from "@/modules/auth/session";
import { billetterieService } from "@/modules/billetterie";
import { SuiviResponsables } from "@/modules/billetterie/ui/suivi-responsables";

export async function generateMetadata({ params }: PageProps<"/billetterie/responsables/[id]">): Promise<Metadata> {
  const e = await billetterieService.obtenirEvenement((await params).id.slice(0, 40));
  return { title: e?.libelle ?? "—" };
}

/** Suivi d'un événement : billets consommés non payés et responsables (vendeurs). */
export default async function SuiviEvenement({ params }: PageProps<"/billetterie/responsables/[id]">) {
  const u = await exigerPermissionPage("billet.lire");
  const evenement = await billetterieService.obtenirEvenement((await params).id.slice(0, 40));
  if (!evenement) notFound();
  const [t, tEv, format] = await Promise.all([getTranslations("billets"), getTranslations("evenements"), getFormatter()]);
  return (
    <>
      <div className="px-5 pt-5 sm:px-7">
        <Link href="/billetterie/responsables" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm transition-colors">
          <ArrowLeft className="size-4" />
          {t("tousLesEvenements")}
        </Link>
      </div>
      <PageHeader
        className="pt-3"
        title={evenement.libelle}
        badge={evenement.archiveAt ? tEv("archive") : undefined}
        description={`${t("responsablesTitre")} · ${format.dateTime(new Date(`${depuisDateDb(evenement.date)}T12:00:00Z`), { dateStyle: "full", timeZone: "UTC" })}`}
        actions={
          <Button asChild variant="outline">
            <Link href={`/billetterie/billets/${evenement.id}`}>
              <Ticket />
              {tEv("voirBillets")}
            </Link>
          </Button>
        }
      />
      <SuiviResponsables u={u} evenement={evenement} />
    </>
  );
}
