import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Pagination simple par liens (préserve les autres paramètres d'URL). */
export function PaginationLiens({
  page,
  pages,
  chemin,
  params,
  libelleTotal,
}: {
  page: number;
  pages: number;
  /** Nombre total (déjà inclus dans libelleTotal). */
  total?: number;
  chemin: string;
  params: Record<string, string | undefined>;
  libelleTotal: string;
}) {
  const lien = (p: number) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) u.set(k, v);
    if (p > 1) u.set("page", String(p));
    const s = u.toString();
    return s ? `${chemin}?${s}` : chemin;
  };
  const cls = "inline-flex size-8 items-center justify-center rounded-md border";
  return (
    <div className="text-muted-foreground flex items-center justify-between gap-3 px-5 py-3 text-sm sm:px-7">
      <span className="tabular">{libelleTotal}</span>
      {/* Toujours affichée, même sur une seule page : on voit où l'on est. */}
      {(
        <nav aria-label="Pagination" className="flex items-center gap-2">
          {page > 1 ? (
            <Link href={lien(page - 1)} className={cn(cls, "hover:bg-muted")} aria-label="Page précédente">
              <ChevronLeft className="size-4" />
            </Link>
          ) : (
            <span className={cn(cls, "opacity-40")} aria-hidden>
              <ChevronLeft className="size-4" />
            </span>
          )}
          <span className="tabular text-foreground">
            {page} / {pages}
          </span>
          {page < pages ? (
            <Link href={lien(page + 1)} className={cn(cls, "hover:bg-muted")} aria-label="Page suivante">
              <ChevronRight className="size-4" />
            </Link>
          ) : (
            <span className={cn(cls, "opacity-40")} aria-hidden>
              <ChevronRight className="size-4" />
            </span>
          )}
        </nav>
      )}
    </div>
  );
}
