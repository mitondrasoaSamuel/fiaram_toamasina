"use client";

import { useEffect } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeftRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { EgliseLogo } from "@/components/brand/eglise-logo";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ICONE_ESPACE, type NavSection } from "./nav";
import { useShell } from "./app-shell";

type Props = {
  sections: NavSection[];
  replie: boolean;
  onBasculer: () => void;
  mobileOuvert: boolean;
  onMobileOuvert: (o: boolean) => void;
};

export function Sidebar({ sections, replie, onBasculer, mobileOuvert, onMobileOuvert }: Props) {
  const t = useTranslations("nav");
  return (
    <>
      <aside
        aria-label={t("menu")}
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col transition-[width] duration-200 lg:flex",
          replie ? "w-[72px]" : "w-64",
        )}
      >
        <SidebarContenu sections={sections} replie={replie} />
        <div className={cn("px-3 pb-4", replie && "flex justify-center")}>
          <button
            type="button"
            onClick={onBasculer}
            className="text-muted-foreground hover:text-foreground hover:bg-sidebar-accent flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm"
            aria-label={replie ? t("deplier") : t("replier")}
            aria-expanded={!replie}
          >
            {replie ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
            {!replie && <span>{t("replier")}</span>}
          </button>
        </div>
      </aside>

      <Sheet open={mobileOuvert} onOpenChange={onMobileOuvert}>
        <SheetContent side="left" className="bg-canvas w-72 p-0">
          <SheetTitle className="sr-only">{t("menu")}</SheetTitle>
          <SidebarContenu sections={sections} replie={false} />
        </SheetContent>
      </Sheet>
    </>
  );
}

function SidebarContenu({ sections, replie }: { sections: NavSection[]; replie: boolean }) {
  const t = useTranslations("nav");
  const tEsp = useTranslations("espace");
  const chemin = usePathname();
  const router = useRouter();
  const { marque, espace, espaces } = useShell();
  const IconeEspace = espace ? ICONE_ESPACE[espace] : null;

  useEffect(() => {
    for (const section of sections) {
      for (const item of section.items) router.prefetch(item.href);
    }
  }, [router, sections]);

  // L'entrée la plus spécifique correspondant au chemin est active.
  const hrefActif = sections
    .flatMap((s) => s.items.map((i) => i.href))
    .filter((h) => chemin === h || chemin.startsWith(`${h}/`))
    .sort((a, b) => b.length - a.length)[0];
  const actif = (href: string) => href === hrefActif;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={cn("flex h-16 items-center gap-2.5 px-4", replie && "justify-center px-0")}>
        <EgliseLogo marque={marque} />
        {!replie && (
          <span className="text-foreground truncate text-[15px] font-semibold tracking-tight">{marque.nomEglise}</span>
        )}
      </div>

      {espace && IconeEspace && (
        <div className={cn("px-3 pb-2", replie && "flex justify-center")}>
          <ItemLien
            href="/espace"
            replie={replie}
            label={espaces.length > 1 ? tEsp("changer") : tEsp(espace)}
            className="bg-card hover:bg-card/70"
          >
            <IconeEspace className="text-brand size-[18px] shrink-0" />
            {!replie && (
              <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                <span className="truncate font-medium">{tEsp(espace)}</span>
                {espaces.length > 1 && <ArrowLeftRight className="text-muted-foreground size-3.5" />}
              </span>
            )}
          </ItemLien>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-3 py-2">
        {sections.map((s) => (
          <div key={s.cle} className="mb-5">
            {!replie ? (
              <p className="text-muted-foreground mb-1.5 px-2.5 text-xs font-medium">{t(s.cle)}</p>
            ) : (
              <div className="bg-border mx-auto mb-2 h-px w-6" aria-hidden />
            )}
            <ul className="grid gap-0.5">
              {s.items.map((i) => {
                const a = actif(i.href);
                return (
                  <li key={i.href} className={cn(replie && "flex justify-center")}>
                    <ItemLien
                      href={i.href}
                      replie={replie}
                      label={t(i.cle)}
                      aria-current={a ? "page" : undefined}
                      className={cn(
                        a
                          ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                          : "text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-foreground",
                      )}
                    >
                      <i.icon className={cn("size-[18px] shrink-0", a ? "text-brand" : "opacity-80")} strokeWidth={1.75} />
                      {!replie && <span className="truncate">{t(i.cle)}</span>}
                    </ItemLien>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}

function IndicationNavigation() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return <span className="bg-brand/15 absolute inset-0 rounded-lg" aria-hidden />;
}

function ItemLien({
  href,
  replie,
  label,
  className,
  children,
  ...rest
}: {
  href: string;
  replie: boolean;
  label: string;
  className?: string;
  children: React.ReactNode;
  "aria-current"?: "page";
}) {
  const lien = (
    <Link
      href={href}
      {...rest}
      aria-label={replie ? label : undefined}
      className={cn(
        "relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors duration-150",
        replie ? "w-10 justify-center px-0" : "w-full",
        className,
      )}
    >
      <IndicationNavigation />
      {children}
    </Link>
  );
  if (!replie) return lien;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{lien}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}
