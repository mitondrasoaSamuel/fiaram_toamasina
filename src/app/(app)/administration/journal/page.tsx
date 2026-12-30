import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { ClipboardList } from "lucide-react";
import { EmptyState } from "@/components/ui-kit/empty-state";
import { FiltreDate } from "@/components/ui-kit/filtre-date";
import { FiltreSelect } from "@/components/ui-kit/filtre-select";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PaginationLiens } from "@/components/ui-kit/pagination-liens";
import { SearchInput } from "@/components/ui-kit/search-input";
import { param } from "@/lib/pagination";
import { journalService } from "@/modules/administration/journal";
import { exigerPermissionPage } from "@/modules/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("journal");
  return { title: t("title") };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function JournalPage({ searchParams }: PageProps<"/administration/journal">) {
  await exigerPermissionPage("admin.audit");
  const sp = await searchParams;
  const f = {
    entite: param(sp, "entite")?.slice(0, 40),
    utilisateurId: param(sp, "utilisateur")?.slice(0, 40),
    action: param(sp, "q")?.slice(0, 80),
    du: DATE.test(param(sp, "du") ?? "") ? param(sp, "du") : undefined,
    au: DATE.test(param(sp, "au") ?? "") ? param(sp, "au") : undefined,
    page: Math.max(1, Number(param(sp, "page")) || 1),
  };
  const [t, tc, format] = await Promise.all([getTranslations("journal"), getTranslations("common"), getFormatter()]);
  // La recherche porte aussi sur les libellés affichés (« Encaissement », « Personne ajoutée »…).
  const sansAccent = (x: string) => x.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const libelles = t.raw("actions" as never) as Record<string, string>;
  const actionsLibelle = f.action
    ? Object.entries(libelles).filter(([, l]) => sansAccent(l).includes(sansAccent(f.action!))).map(([k]) => k.replace(/_/g, "."))
    : [];
  const [liste, filtres] = await Promise.all([journalService.lister({ ...f, actionsLibelle }), journalService.filtres()]);

  const libelleAction = (a: string) => {
    const k = `actions.${a.replace(/\./g, "_")}`;
    return t.has(k as never) ? t(k as never) : a;
  };
  const nomEntite = (e: string) => (t.has(`entites.${e}` as never) ? t(`entites.${e}` as never) : e);

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <div className="flex flex-col gap-2 px-5 pb-4 sm:flex-row sm:flex-wrap sm:items-center sm:px-7">
        <SearchInput placeholder={t("recherche")} />
        <FiltreSelect
          cle="entite"
          label={t("element")}
          libelleTous={t("toutesEntites")}
          options={filtres.entites.map((e) => ({ value: e, label: nomEntite(e) }))}
        />
        <FiltreSelect
          cle="utilisateur"
          label={t("utilisateur")}
          libelleTous={t("tousUtilisateurs")}
          options={filtres.utilisateurs.map((u) => ({ value: u.id, label: u.nom }))}
        />
        <FiltreDate cle="du" label={t("du")} />
        <FiltreDate cle="au" label={t("au")} />
      </div>

      {liste.items.length === 0 ? (
        <EmptyState icon={ClipboardList} title={t("vide")} className="py-20" />
      ) : (
        <>
          <ul className="divide-y">
            {liste.items.map((j) => {
              const details = j.avant !== null || j.apres !== null;
              const cible = (x: typeof j) =>
                x.cible ? (x.cible.type === "operation" ? `${t("operationNumero", { numero: x.cible.numero })} — ${x.cible.libelle}` : x.cible.texte) : x.entite === "Sauvegarde" ? x.entiteId : null;
              return (
                <li key={String(j.id)} className="px-5 py-3 sm:px-7">
                  <details className="group">
                    <summary
                      className={`grid list-none grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 sm:grid-cols-[150px_minmax(0,0.8fr)_minmax(0,1.2fr)_minmax(0,1.3fr)] ${details || j.ip ? "cursor-pointer" : "pointer-events-none"}`}
                    >
                      <time dateTime={j.at.toISOString()} className="text-muted-foreground tabular text-[13px]">
                        {format.dateTime(j.at, { dateStyle: "short", timeStyle: "medium" })}
                      </time>
                      <span className="truncate text-sm sm:order-none">{j.utilisateur?.nom ?? t("systeme")}</span>
                      <span className="text-foreground truncate text-sm font-medium">{libelleAction(j.action)}</span>
                      <span className="text-muted-foreground truncate text-[13px]">
                        {nomEntite(j.entite)}
                        {cible(j) ? ` · ${cible(j)}` : ""}
                      </span>
                    </summary>
                    {details || j.ip ? (
                      <div className="bg-muted/60 mt-3 grid grid-cols-1 gap-3 rounded-xl p-3 text-[13px] sm:grid-cols-2">
                        {(["avant", "apres"] as const).map((k) =>
                          j[k] !== null ? (
                            <div key={k} className="min-w-0">
                              <p className="text-muted-foreground mb-1 text-xs font-medium">{t(k)}</p>
                              <dl className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-x-3 gap-y-1">
                                {Object.entries(aplatir(j[k])).map(([cle, valeur]) => (
                                  <div key={cle} className="contents">
                                    <dt className="text-muted-foreground truncate">{cle}</dt>
                                    <dd className="break-words">{valeur}</dd>
                                  </div>
                                ))}
                              </dl>
                            </div>
                          ) : null,
                        )}
                        {j.ip ? <p className="text-muted-foreground text-xs sm:col-span-2">{t("adresse", { ip: j.ip })}</p> : null}
                      </div>
                    ) : null}
                  </details>
                </li>
              );
            })}
          </ul>
          <PaginationLiens
            page={liste.page}
            pages={liste.pages}
            total={liste.total}
            chemin="/administration/journal"
            params={{ entite: f.entite, utilisateur: f.utilisateurId, q: f.action, du: f.du, au: f.au }}
            libelleTotal={tc("total", { n: liste.total })}
          />
        </>
      )}
    </>
  );
}

/** Données d'audit à plat, en texte lisible : « roles » → « TRESORIER, ADMIN ». */
function aplatir(v: unknown, prefixe = ""): Record<string, string> {
  if (v === null || v === undefined) return prefixe ? { [prefixe]: "—" } : {};
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x !== "object" || x === null)) return { [prefixe || "valeur"]: v.join(", ") || "—" };
    return Object.assign({}, ...v.map((x, i) => aplatir(x, `${prefixe}${prefixe ? " " : ""}${i + 1}`)));
  }
  if (typeof v === "object") {
    return Object.assign({}, ...Object.entries(v as Record<string, unknown>).map(([k, x]) => aplatir(x, prefixe ? `${prefixe} · ${k}` : k)));
  }
  const texte = typeof v === "boolean" ? (v ? "oui" : "non") : String(v);
  return { [prefixe || "valeur"]: texte };
}
