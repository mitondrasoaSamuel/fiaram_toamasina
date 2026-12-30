import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowLeft, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PersonneAvatar } from "@/components/ui-kit/personne-avatar";
import { formaterTelephone } from "@/modules/auth/identifiant";
import { peut } from "@/modules/auth/permissions";
import { exigerPermissionPage } from "@/modules/auth/session";
import { personnesService } from "@/modules/personnes";
import { ArchiverBouton } from "@/modules/personnes/ui/archiver-bouton";
import { PersonneFormDialog } from "@/modules/personnes/ui/personne-form-dialog";

export async function generateMetadata({ params }: PageProps<"/personnes/[id]">): Promise<Metadata> {
  const p = await personnesService.obtenir((await params).id.slice(0, 40));
  return { title: p?.nom ?? "—" };
}

export default async function FichePersonne({ params }: PageProps<"/personnes/[id]">) {
  const u = await exigerPermissionPage("personnes.lire");
  const { id } = await params;
  const p = await personnesService.obtenir(id.slice(0, 40));
  if (!p) notFound();

  const [t, tc, format, sampana, suggestions] = await Promise.all([
    getTranslations("personnes"),
    getTranslations("common"),
    getFormatter(),
    personnesService.listerSampana(),
    personnesService.suggestions(),
  ]);
  const version = p.modifieAt.getTime();
  const archivee = !!p.archiveeAt;

  const lignes: [string, React.ReactNode][] = [
    [t("telephone"), formaterTelephone(p.telephone) || null],
    [t("fivorimbavaka"), p.fivorimbavaka],
    [t("andraikitra"), p.andraikitra],
    [t("olomBoahosotra"), p.olomBoahosotra ? tc("yes") : tc("no")],
    [
      t("sampana"),
      p.sampana.length ? (
        <span className="flex flex-wrap gap-1.5">
          {p.sampana.map((s) => (
            <Badge key={s.sampana.id} variant="secondary">
              {s.sampana.libelle}
            </Badge>
          ))}
        </span>
      ) : null,
    ],
    [t("autresInfos"), p.autresInfos ? <span className="whitespace-pre-line">{p.autresInfos}</span> : null],
  ];

  return (
    <div className="p-5 sm:p-7">
      <Link href="/personnes" className="text-muted-foreground hover:text-foreground mb-5 inline-flex items-center gap-1.5 text-sm">
        <ArrowLeft className="size-4" /> {t("title")}
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <PersonneAvatar id={p.id} nom={p.nom} aPhoto={!!p.photoMime} version={version} className="size-16 text-lg" />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight">{p.nom}</h1>
            {archivee ? (
              <Badge variant="outline" className="text-warning border-warning/40 mt-1">
                {t("archiveeLe", { date: format.dateTime(p.archiveeAt!, { dateStyle: "medium" }) })}
              </Badge>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!archivee && peut(u.roles, "personnes.ecrire") ? (
            <PersonneFormDialog
              sampana={sampana}
              suggestions={suggestions}
              personne={{
                id: p.id,
                nom: p.nom,
                telephone: p.telephone,
                fivorimbavaka: p.fivorimbavaka,
                andraikitra: p.andraikitra,
                olomBoahosotra: p.olomBoahosotra,
                autresInfos: p.autresInfos,
                sampanaIds: p.sampana.map((s) => s.sampana.id),
                photoUrl: p.photoMime ? `/api/fichiers/personnes/${p.id}/photo?v=${version}` : null,
              }}
              declencheur={
                <Button>
                  <Pencil className="size-4" /> {tc("edit")}
                </Button>
              }
            />
          ) : null}
          {peut(u.roles, "personnes.archiver") ? <ArchiverBouton id={p.id} nom={p.nom} archivee={archivee} /> : null}
        </div>
      </div>

      <dl className="bg-muted/50 divide-background mt-7 grid max-w-3xl divide-y rounded-xl">
        {lignes.map(([label, valeur]) => (
          <div key={label} className="grid grid-cols-1 gap-1 px-5 py-3 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-4">
            <dt className="text-muted-foreground text-sm">{label}</dt>
            <dd className="text-sm">{valeur ?? <span className="text-muted-foreground">{t("nonRenseigne")}</span>}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
