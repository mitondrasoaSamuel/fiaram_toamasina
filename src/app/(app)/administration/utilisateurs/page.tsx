import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Plus, UserCog } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui-kit/empty-state";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PaginationLiens } from "@/components/ui-kit/pagination-liens";
import { SearchInput } from "@/components/ui-kit/search-input";
import { param } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import { utilisateursService } from "@/modules/administration/utilisateurs";
import { UtilisateurActions } from "@/modules/administration/utilisateurs/ui/utilisateur-actions";
import { UtilisateurFormDialog } from "@/modules/administration/utilisateurs/ui/utilisateur-form-dialog";
import { formaterTelephone } from "@/modules/auth/identifiant";
import { exigerPermissionPage } from "@/modules/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("utilisateurs");
  return { title: t("title") };
}

export default async function UtilisateursPage({ searchParams }: PageProps<"/administration/utilisateurs">) {
  const moi = await exigerPermissionPage("admin.utilisateurs");
  const sp = await searchParams;
  const q = param(sp, "q")?.slice(0, 100);
  const page = Math.max(1, Number(param(sp, "page")) || 1);
  const [t, tc, tRoles, format, liste] = await Promise.all([
    getTranslations("utilisateurs"),
    getTranslations("common"),
    getTranslations("roles"),
    getFormatter(),
    utilisateursService.lister({ q, page }),
  ]);

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <UtilisateurFormDialog
            declencheur={
              <Button>
                <Plus className="size-4" /> {t("nouveau")}
              </Button>
            }
          />
        }
      />
      <div className="px-5 pb-4 sm:px-7">
        <SearchInput placeholder={t("recherche")} />
      </div>

      {liste.items.length === 0 ? (
        <EmptyState icon={UserCog} title={t("vide")} className="py-20" />
      ) : (
        <>
          <ul className="divide-y">
            {liste.items.map((u) => {
              const contact = [u.email, formaterTelephone(u.telephone)].filter(Boolean).join(" · ");
              return (
                <li
                  key={u.id}
                  className="grid grid-cols-[1fr_auto] items-center gap-3 px-5 py-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto] sm:px-7"
                >
                  <div className={cn("min-w-0", !u.actif && "opacity-60")}>
                    <p className="truncate text-sm font-medium">
                      {u.nom}
                      {u.id === moi.id ? <span className="text-muted-foreground font-normal"> ({t("vous")})</span> : null}
                    </p>
                    <p className="text-muted-foreground truncate text-[13px]">{contact}</p>
                  </div>
                  <div className="hidden flex-wrap gap-1 sm:flex">
                    {u.roles.map((r) => (
                      <Badge key={r.role} variant={r.role === "ADMIN" ? "default" : "secondary"}>
                        {tRoles(r.role)}
                      </Badge>
                    ))}
                  </div>
                  <div className="text-muted-foreground hidden text-[13px] sm:block">
                    {u.actif ? (
                      u.derniereConnexionAt ? (
                        format.relativeTime(u.derniereConnexionAt)
                      ) : (
                        t("jamais")
                      )
                    ) : (
                      <Badge variant="outline" className="text-destructive border-destructive/30">
                        {t("inactif")}
                      </Badge>
                    )}
                  </div>
                  <UtilisateurActions
                    actif={u.actif}
                    soiMeme={u.id === moi.id}
                    utilisateur={{ id: u.id, nom: u.nom, email: u.email, telephone: u.telephone, roles: u.roles.map((r) => r.role) }}
                  />
                </li>
              );
            })}
          </ul>
          <PaginationLiens
            page={liste.page}
            pages={liste.pages}
            total={liste.total}
            chemin="/administration/utilisateurs"
            params={{ q }}
            libelleTotal={tc("total", { n: liste.total })}
          />
        </>
      )}
    </>
  );
}
