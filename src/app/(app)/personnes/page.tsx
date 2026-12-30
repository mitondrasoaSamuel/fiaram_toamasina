import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Plus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui-kit/empty-state";
import { FiltreSelect } from "@/components/ui-kit/filtre-select";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PaginationLiens } from "@/components/ui-kit/pagination-liens";
import { PersonneAvatar } from "@/components/ui-kit/personne-avatar";
import { SearchInput } from "@/components/ui-kit/search-input";
import { param } from "@/lib/pagination";
import { formaterTelephone } from "@/modules/auth/identifiant";
import { peut } from "@/modules/auth/permissions";
import { exigerPermissionPage } from "@/modules/auth/session";
import { personnesService } from "@/modules/personnes";
import { PersonneFormDialog } from "@/modules/personnes/ui/personne-form-dialog";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("personnes");
  return { title: t("title") };
}

export default async function PersonnesPage({ searchParams }: PageProps<"/personnes">) {
  const u = await exigerPermissionPage("personnes.lire");
  const sp = await searchParams;
  const q = param(sp, "q")?.slice(0, 100);
  const sampanaParam = param(sp, "sampana");
  const statut = param(sp, "statut") === "archivees" ? "archivees" : undefined;
  const sampanaId = sampanaParam && /^\d+$/.test(sampanaParam) ? Number(sampanaParam) : undefined;
  const page = Math.max(1, Number(param(sp, "page")) || 1);

  const [t, tc, liste, sampana, suggestions] = await Promise.all([
    getTranslations("personnes"),
    getTranslations("common"),
    personnesService.lister({ q, sampanaId, archivees: !!statut, page }),
    personnesService.listerSampana(),
    personnesService.suggestions(),
  ]);
  const ecrire = peut(u.roles, "personnes.ecrire");
  const filtre = !!(q || sampanaId || statut);

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          ecrire ? (
            <PersonneFormDialog
              sampana={sampana}
              suggestions={suggestions}
              declencheur={
                <Button>
                  <Plus className="size-4" /> {t("nouvelle")}
                </Button>
              }
            />
          ) : null
        }
      />

      <div className="flex flex-col gap-2 px-5 pb-4 sm:flex-row sm:flex-wrap sm:items-center sm:px-7">
        <SearchInput placeholder={t("recherche")} />
        <FiltreSelect
          cle="sampana"
          label={t("sampana")}
          libelleTous={t("tousSampana")}
          options={sampana.map((s) => ({ value: String(s.id), label: s.libelle }))}
        />
        <FiltreSelect
          cle="statut"
          label={t("actives")}
          defaut="actives"
          options={[
            { value: "actives", label: t("actives") },
            { value: "archivees", label: t("archivees") },
          ]}
        />
      </div>

      {liste.items.length === 0 ? (
        <EmptyState icon={Users} title={filtre ? t("videRecherche") : t("vide")} className="py-20" />
      ) : (
        <>
          <ul className="divide-y">
            {liste.items.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/personnes/${p.id}`}
                  className="hover:bg-muted/60 focus-visible:bg-muted grid grid-cols-[auto_1fr_auto] items-center gap-3 px-5 py-3 outline-none sm:grid-cols-[auto_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:px-7"
                >
                  <PersonneAvatar id={p.id} nom={p.nom} aPhoto={!!p.photoMime} version={p.modifieAt.getTime()} />
                  <span className="min-w-0">
                    <span className="text-foreground block truncate text-sm font-medium">{p.nom}</span>
                    <span className="text-muted-foreground tabular block truncate text-[13px]">
                      {formaterTelephone(p.telephone) || "—"}
                      <span className="sm:hidden">{p.andraikitra ? ` · ${p.andraikitra}` : ""}</span>
                    </span>
                  </span>
                  <span className="text-muted-foreground hidden truncate text-sm sm:block">{p.fivorimbavaka ?? "—"}</span>
                  <span className="text-muted-foreground hidden truncate text-sm sm:block">{p.andraikitra ?? "—"}</span>
                  <span className="flex flex-wrap justify-end gap-1">
                    {p.olomBoahosotra ? (
                      <Badge variant="outline" className="border-brand/30 text-brand hidden md:inline-flex">
                        {t("olomBoahosotra")}
                      </Badge>
                    ) : null}
                    {p.sampana.map((s) => (
                      <Badge key={s.sampana.id} variant="secondary">
                        {s.sampana.libelle}
                      </Badge>
                    ))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <PaginationLiens
            page={liste.page}
            pages={liste.pages}
            total={liste.total}
            chemin="/personnes"
            params={{ q, sampana: sampanaParam, statut }}
            libelleTotal={tc("total", { n: liste.total })}
          />
        </>
      )}
    </>
  );
}
