"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Traduit une clé d'erreur (namespace « errors »), avec repli sûr. */
export function useTErreur() {
  const t = useTranslations("errors");
  return (code: string | undefined, params?: Record<string, string | number>) => {
    if (!code) return undefined;
    const k = code as Parameters<typeof t>[0];
    return t.has(k) ? t(k, params as never) : t("inattendue");
  };
}

type Props = {
  label: React.ReactNode;
  error?: string;
  hint?: React.ReactNode;
  className?: string;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => React.ReactNode;
};

/** Champ de formulaire accessible : libellé, aide et erreur reliés au contrôle. */
export function Field({ label, error, hint, className, children }: Props) {
  const id = useId();
  const tErr = useTErreur();
  const descId = error || hint ? `${id}-desc` : undefined;
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id} className="text-[13px] font-medium text-foreground/90">
        {label}
      </Label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": descId })}
      {error ? (
        <p id={descId} className="text-destructive text-[13px]" role="alert">
          {tErr(error)}
        </p>
      ) : hint ? (
        <p id={descId} className="text-muted-foreground text-[13px]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Liste d'erreurs sans celle du champ donné (qu'on est en train de corriger). */
export function sansErreur(erreurs: Record<string, string>, champ: string): Record<string, string> {
  return Object.fromEntries(Object.entries(erreurs).filter(([k]) => k !== champ));
}
