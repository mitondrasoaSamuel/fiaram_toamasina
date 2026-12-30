import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SearchInput } from "@/components/ui-kit/search-input";
import { cn } from "@/lib/utils";

/** Onglets « En cours / Archivés » et recherche d'un événement par son nom. */
export async function BarreEvenements({ chemin, archives }: { chemin: string; archives: boolean }) {
  const t = await getTranslations("evenements");
  return (
    <div className="flex flex-col gap-2 px-5 pb-3 sm:flex-row sm:items-center sm:justify-between sm:px-7">
      <nav aria-label={t("title")} className="flex gap-1">
        {[
          { href: chemin, label: t("actifs"), actif: !archives },
          { href: `${chemin}?archives=1`, label: t("archives"), actif: archives },
        ].map((o) => (
          <Link
            key={o.href}
            href={o.href}
            aria-current={o.actif ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm transition-colors",
              o.actif ? "bg-muted text-foreground font-medium" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </Link>
        ))}
      </nav>
      <SearchInput placeholder={t("recherche")} className="sm:w-72" />
    </div>
  );
}
