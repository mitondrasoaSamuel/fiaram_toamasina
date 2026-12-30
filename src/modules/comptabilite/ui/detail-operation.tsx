"use client";

import { createContext, use, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowDownLeft, ArrowUpRight, Ban } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Données d'une opération déjà formatées côté serveur (dates, montants). */
export type DetailOperation = {
  id: string;
  numero: number;
  type: "E" | "D";
  date: string;
  montant: string;
  soldeApres: string;
  antony: string;
  personne: string | null;
  origine: string | null;
  fanamarinana: string | null;
  signature: { nom: string; le: string } | null;
  creePar: string;
  creeLe: string;
  annulation: { le: string; par: string; motif: string } | null;
};

const Ctx = createContext<(d: DetailOperation) => void>(() => {});

/** Fenêtre de détail partagée par toutes les lignes de la caisse. */
export function DetailOperationProvider({ children }: { children: React.ReactNode }) {
  const t = useTranslations("caisse");
  const [detail, setDetail] = useState<DetailOperation | null>(null);
  const d = detail;
  return (
    <Ctx value={setDetail}>
      {children}
      <Dialog open={!!d} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
          {d ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span
                    className={cn(
                      "grid size-8 place-items-center rounded-full",
                      d.type === "E" ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive",
                    )}
                  >
                    {d.type === "E" ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                  </span>
                  {t("detailTitre", { numero: d.numero })}
                </DialogTitle>
                <DialogDescription>{d.type === "E" ? t("encaissement") : t("decaissement")}</DialogDescription>
              </DialogHeader>

              <p
                className={cn(
                  "tabular text-3xl font-semibold",
                  d.type === "E" ? "text-success" : "text-destructive",
                  d.annulation && "text-muted-foreground line-through",
                )}
              >
                {d.type === "E" ? "+" : "−"}
                {d.montant}
              </p>

              {d.annulation ? (
                <div className="bg-danger-soft text-destructive flex gap-2.5 rounded-xl px-3.5 py-3 text-sm">
                  <Ban className="mt-0.5 size-4 shrink-0" />
                  <p>{t("annuleeLe", { date: d.annulation.le, nom: d.annulation.par, motif: d.annulation.motif })}</p>
                </div>
              ) : null}

              <dl className="bg-muted/60 grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-x-4 gap-y-2.5 rounded-xl px-4 py-3.5 text-sm">
                {[
                  [t("date"), d.date],
                  [t("antony"), d.antony],
                  [t("personne"), d.personne ?? "—"],
                  [t("volaSisa"), d.soldeApres],
                  ...(d.origine ? [[t("origine"), d.origine]] : []),
                  [t("saisiePar"), `${d.creePar} · ${d.creeLe}`],
                ].map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="font-medium break-words">{v}</dd>
                  </div>
                ))}
              </dl>

              <section className="grid gap-2">
                <h3 className="text-[13px] font-medium">{t("fanamarinana")}</h3>
                {d.fanamarinana ? <p className="text-sm whitespace-pre-line">{d.fanamarinana}</p> : null}
                {d.signature ? (
                  <figure className="grid gap-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/fichiers/signatures/${d.id}`}
                      alt={`${t("signature")} : ${d.signature.nom}`}
                      className="h-32 w-full rounded-lg border bg-white object-contain"
                    />
                    <figcaption className="text-muted-foreground text-xs">
                      {d.signature.nom} · {d.signature.le}
                    </figcaption>
                  </figure>
                ) : null}
                {!d.fanamarinana && !d.signature ? <p className="text-muted-foreground text-sm">—</p> : null}
              </section>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </Ctx>
  );
}

/**
 * Ligne (tableau ou carte) qui ouvre le détail au double-clic, ou avec
 * Entrée au clavier. Les boutons de la ligne gardent leur propre action.
 */
export function LigneOperation({
  detail,
  as = "tr",
  className,
  children,
}: {
  detail: DetailOperation;
  as?: "tr" | "li";
  className?: string;
  children: React.ReactNode;
}) {
  const ouvrir = use(Ctx);
  const t = useTranslations("caisse");
  const surBouton = (e: React.SyntheticEvent) => (e.target as HTMLElement).closest("button, a, input, [role='dialog']");
  const props = {
    className: cn("cursor-pointer transition-colors hover:bg-muted/50 focus-visible:bg-muted/60 focus-visible:outline-none", className),
    tabIndex: 0,
    title: t("doubleCliquer"),
    "aria-label": t("detailTitre", { numero: detail.numero }),
    onDoubleClick: (e: React.MouseEvent) => {
      if (!surBouton(e)) ouvrir(detail);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !surBouton(e)) ouvrir(detail);
    },
  };
  return as === "tr" ? <tr {...props}>{children}</tr> : <li {...props}>{children}</li>;
}
