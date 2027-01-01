import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowLeft, Landmark, Ticket } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui-kit/panel";
import { depuisDateDb } from "@/lib/dates";
import { formatAriary } from "@/lib/money";
import { peut } from "@/modules/auth/permissions";
import { exigerPermissionPage } from "@/modules/auth/session";
import { billetterieService } from "@/modules/billetterie";
import { EvenementFormDialog } from "@/modules/billetterie/ui/evenement-form-dialog";
import { AjouterTypeDialog, ArchiverEvenement, VerserBouton } from "@/modules/billetterie/ui/evenement-outils";
import { Progression } from "@/modules/billetterie/ui/progression";
import { TableauParType } from "@/modules/billetterie/ui/tableau-par-type";

export async function generateMetadata({ params }: PageProps<"/billetterie/evenements/[id]">): Promise<Metadata> {
  const e = await billetterieService.obtenirEvenement((await params).id.slice(0, 40));
  return { title: e?.libelle ?? "—" };
}

export default async function EvenementPage({ params }: PageProps<"/billetterie/evenements/[id]">) {
  const u = await exigerPermissionPage("billet.lire");
  const e = await billetterieService.obtenirEvenement((await params).id.slice(0, 40));
  if (!e) notFound();
  const [t, format, st, versements] = await Promise.all([
    getTranslations("evenements"),
    getFormatter(),
    billetterieService.statistiques(e.id),
    billetterieService.versements(e.id),
  ]);
  const gerer = peut(u.roles, "billet.evenements.gerer");
  const date = depuisDateDb(e.date);
  const dateLongue = format.dateTime(new Date(`${date}T12:00:00Z`), { dateStyle: "full", timeZone: "UTC" });
  const dateCourte = (d: Date) => format.dateTime(new Date(`${depuisDateDb(d)}T12:00:00Z`), { dateStyle: "medium", timeZone: "UTC" });
  const prochain = (e.types.at(-1)?.numeroFin ?? 0) + 1;

  const chiffres = [
    { label: t("attribues"), valeur: `${st.attribues} / ${st.total}` },
    { label: t("payes"), valeur: String(st.payes) },
    { label: t("consommes"), valeur: String(st.consommes) },
    { label: t("restants"), valeur: String(st.restants) },
    ...(st.consommesNonPayes > 0
      ? [{ label: t("consommesNonPayes"), valeur: `${st.consommesNonPayes} · ${formatAriary(st.montantConsommesNonPayes)}`, alerte: true }]
      : []),
  ];

  return (
    <div className="pb-6">
      <div className="px-5 pt-5 sm:px-7">
        <Link href="/billetterie/evenements" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm transition-colors">
          <ArrowLeft className="size-4" />
          {t("title")}
        </Link>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-4 px-5 pt-3 pb-5 sm:px-7">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold">
            {e.libelle}
            {e.archiveAt ? <Badge variant="secondary">{t("archive")}</Badge> : null}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm first-letter:uppercase">{dateLongue}</p>
          {e.archiveAt && e.clotureNom ? (
            <p className="text-muted-foreground mt-2 text-sm">
              {t("cloturePar", { nom: e.clotureNom })}
              {e.clotureRemarque ? ` — ${e.clotureRemarque}` : ""}
            </p>
          ) : null}
          {e.archiveAt && e.clotureNom ? (
            // eslint-disable-next-line @next/next/no-img-element -- signature servie par une route privée
            <img src={`/api/fichiers/clotures/${e.id}`} alt={t("clotureSignature")} className="mt-2 h-12 w-36 rounded-md border bg-white object-contain" />
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {gerer ? (
            <ArchiverEvenement id={e.id} archive={!!e.archiveAt} montantTexte={formatAriary(st.nonVerse)} nb={st.nbNonVerses} nomSuggere={u.nom} />
          ) : null}
          {gerer ? <EvenementFormDialog evenement={{ id: e.id, libelle: e.libelle, date }} /> : null}
          {gerer && !e.archiveAt ? <AjouterTypeDialog evenementId={e.id} prochainNumero={prochain} /> : null}
          <Button asChild>
            <Link href={`/billetterie/evenements/${e.id}/billets`}>
              <Ticket />
              {t("voirBillets")}
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 px-5 sm:px-7 grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        {/* Argent : le chiffre qui compte pour la caisse */}
        <section className="bg-brand-deep rounded-2xl px-5 py-5 text-white sm:px-6">
          <p className="text-sm text-white/70">{t("recu")}</p>
          <p className="tabular mt-1 text-[28px] font-semibold">{formatAriary(st.recu)}</p>
          <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl bg-white/[0.06] px-3.5 py-2.5">
              <dt className="text-white/70">{t("resteAEncaisser")}</dt>
              <dd className="tabular mt-0.5 font-medium">{formatAriary(st.resteAEncaisser)}</dd>
            </div>
            <div className="rounded-xl bg-white/[0.06] px-3.5 py-2.5">
              <dt className="text-white/70">{t("nonVerse")}</dt>
              <dd className="tabular mt-0.5 font-medium">{formatAriary(st.nonVerse)}</dd>
            </div>
          </dl>
        </section>
        <section className="bg-muted/60 flex flex-col justify-between gap-4 rounded-2xl px-5 py-5 sm:px-6">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            {chiffres.map((c) => (
              <div key={c.label} className={"alerte" in c ? "col-span-2" : undefined}>
                <dt className={"alerte" in c ? "text-destructive text-sm" : "text-muted-foreground text-sm"}>{c.label}</dt>
                <dd className={"alerte" in c ? "tabular text-destructive text-lg font-semibold" : "tabular text-lg font-semibold"}>{c.valeur}</dd>
              </div>
            ))}
          </dl>
          <Progression total={st.total} attribues={st.attribues} payes={st.payes} consommes={st.consommes} />
        </section>
      </div>

      <div className="mt-4 grid gap-4 px-5 sm:px-7 grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title={t("parType")}>
          <TableauParType lignes={st.parType} />
        </Panel>

        <Panel
          title={t("versements")}
          actions={
            peut(u.roles, "billet.verser") ? (
              <VerserBouton evenementId={e.id} montant={st.nonVerse} montantTexte={formatAriary(st.nonVerse)} nb={st.nbNonVerses} nomSuggere={u.nom} />
            ) : null
          }
        >
          {versements.length === 0 ? (
            <p className="text-muted-foreground px-5 pb-5 text-sm">{t("aucunVersement")}</p>
          ) : (
            <ul className="divide-background divide-y px-5 pb-3">
              {versements.map((v) => (
                <li key={v.id} className="flex items-center gap-3 py-2.5">
                  <span className="bg-success/15 text-success grid size-8 shrink-0 place-items-center rounded-full">
                    <Landmark className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">
                      {v.operation ? dateCourte(v.operation.date) : format.dateTime(v.creeAt, { dateStyle: "medium", timeZone: "Indian/Antananarivo" })}
                    </span>
                    <span className="text-muted-foreground block text-xs">
                      {v.operation
                        ? t("versementLigne", { numero: v.operation.numero, n: v.nbBillets })
                        : t("versementImporte", { n: v.nbBillets })}
                    </span>
                  </span>
                  <span className="tabular text-success text-sm font-semibold">{formatAriary(v.montant)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
