import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type Stat = { label: string; valeur: string; icon: LucideIcon; ton?: "neutre" | "positif" | "negatif" };

/**
 * Bandeau bleu nuit du tableau de bord : salutation, filtres de période,
 * cartes de chiffres.
 */
export function DashboardBanner({
  salutation,
  sousTitre,
  periodes,
  stats,
}: {
  salutation: string;
  sousTitre?: string;
  periodes?: { href: string; label: string; actif: boolean }[];
  stats: Stat[];
}) {
  return (
    <section className="bg-brand-deep relative overflow-hidden rounded-xl px-5 py-6 text-white sm:px-7 sm:py-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-medium">{salutation}</h1>
          {sousTitre ? <p className="mt-1 text-sm text-white/70">{sousTitre}</p> : null}
        </div>
        {periodes ? (
          <nav aria-label="Période" className="relative flex max-w-full overflow-x-auto rounded-lg bg-white/10 p-0.5 [scrollbar-width:none]">
            {periodes.map((p) => (
              <Link
                key={p.href}
                href={p.href}
                aria-current={p.actif ? "true" : undefined}
                scroll={false}
                className={cn(
                  "shrink-0 rounded-md px-2.5 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors sm:px-3",
                  p.actif ? "text-brand-deep bg-white" : "text-white/80 hover:text-white",
                )}
              >
                {p.label}
              </Link>
            ))}
          </nav>
        ) : null}
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-2 lg:grid-cols-5">
        {stats.map((s, i) => (
          <div
            key={s.label}
            className={cn(
              "rounded-xl px-4 py-3.5",
              i === 0 ? "col-span-2 bg-white/[0.1] lg:py-4" : "bg-white/[0.05]",
              // Nombre impair de petites cartes : la dernière occupe la ligne sur téléphone.
              i > 0 && i === stats.length - 1 && (stats.length - 1) % 2 === 1 && "col-span-2 lg:col-span-1",
            )}
          >
            <dt className="flex items-center gap-2 text-[13px] text-white/70">
              <s.icon className="size-4" strokeWidth={1.75} />
              {s.label}
            </dt>
            <dd
              className={cn(
                "tabular mt-1.5 text-lg font-semibold sm:text-xl",
                i === 0 && "text-2xl sm:text-[28px]",
                s.ton === "negatif" && "text-[#ffb4b4]",
                s.ton === "positif" && "text-[#a8e6c3]",
              )}
            >
              {s.valeur}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
