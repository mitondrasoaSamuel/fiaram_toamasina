"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { changerLangueAction } from "@/i18n/actions";
import { LANGUES } from "@/i18n/config";
import { cn } from "@/lib/utils";

/** Bascule FR / MG. */
export function LangueSwitch() {
  const t = useTranslations("header");
  const locale = useLocale();
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  return (
    <div
      role="group"
      aria-label={t("langue")}
      className={cn("bg-muted flex h-9 items-center rounded-lg p-0.5", enCours && "opacity-70")}
    >
      {LANGUES.map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={locale === l}
          disabled={enCours}
          onClick={() =>
            demarrer(async () => {
              await changerLangueAction(l);
              router.refresh();
            })
          }
          className={cn(
            "h-8 rounded-md px-2.5 text-xs font-semibold uppercase transition-colors",
            locale === l ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
