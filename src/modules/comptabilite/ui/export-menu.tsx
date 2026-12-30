"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

type Choix = "affichee" | "dates" | "annee" | "tout";

/**
 * Export du registre de caisse (« Bokim-bola ») : période au choix, format,
 * et les opérations annulées seulement si on les demande.
 */
export function ExportMenu({ params, aujourdhui, premiereAnnee }: { params: Record<string, string>; aujourdhui: string; premiereAnnee: number }) {
  const t = useTranslations("caisse");
  const [ouvert, setOuvert] = useState(false);
  const [choix, setChoix] = useState<Choix>("affichee");
  const [du, setDu] = useState(`${aujourdhui.slice(0, 4)}-01-01`);
  const [au, setAu] = useState(aujourdhui);
  const anCourant = Number(aujourdhui.slice(0, 4));
  const [an, setAn] = useState(String(anCourant));
  const [annulees, setAnnulees] = useState(false);
  const [format, setFormat] = useState<"pdf" | "xlsx">("pdf");
  const [montants, setMontants] = useState<"decimales" | "ariary">("decimales");
  const annees = Array.from({ length: Math.max(1, anCourant - premiereAnnee + 1) }, (_, i) => String(anCourant - i));

  const lien = () => {
    // Les autres filtres affichés (type, antony, personne) sont conservés.
    const p: Record<string, string> = Object.fromEntries(Object.entries(params).filter(([k]) => !["periode", "du", "au", "an", "annulees"].includes(k)));
    if (choix === "affichee") Object.assign(p, Object.fromEntries(Object.entries(params).filter(([k]) => ["periode", "du", "au", "an"].includes(k))));
    if (choix === "dates") Object.assign(p, { periode: "perso", du, au });
    if (choix === "annee") Object.assign(p, { periode: "an", an });
    if (choix === "tout") p.periode = "tout";
    if (annulees) p.annulees = "afficher";
    return `/api/comptabilite/export?${new URLSearchParams({ ...p, format, montants }).toString()}`;
  };

  const options: { v: Choix; label: string }[] = [
    { v: "affichee", label: t("exportAffichee") },
    { v: "dates", label: t("exportDates") },
    { v: "annee", label: t("exportAnnee") },
    { v: "tout", label: t("tout") },
  ];

  return (
    <Dialog open={ouvert} onOpenChange={setOuvert}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Download className="size-4" /> {t("exporter")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("exportTitre")}</DialogTitle>
          <DialogDescription>{t("exportTexte")}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-4">
          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-[13px] font-medium">{t("periode")}</legend>
            <div role="radiogroup" className="grid grid-cols-2 gap-2">
              {options.map((o) => (
                <button
                  key={o.v}
                  type="button"
                  role="radio"
                  aria-checked={choix === o.v}
                  onClick={() => setChoix(o.v)}
                  className={cn(
                    "rounded-lg px-3 py-2 text-left text-sm transition-colors",
                    choix === o.v ? "bg-brand-soft text-brand font-medium ring-1 ring-brand/30" : "bg-muted/60 hover:bg-muted",
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>
            {choix === "dates" ? (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="grid gap-1">
                  <Label htmlFor="export-du" className="text-xs">{t("du")}</Label>
                  <Input id="export-du" type="date" value={du} max={au} onChange={(e) => setDu(e.target.value)} />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="export-au" className="text-xs">{t("au")}</Label>
                  <Input id="export-au" type="date" value={au} min={du} onChange={(e) => setAu(e.target.value)} />
                </div>
              </div>
            ) : null}
            {choix === "annee" ? (
              <Select value={an} onValueChange={setAn}>
                <SelectTrigger className="w-full" aria-label={t("exportAnnee")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {annees.map((a) => (
                    <SelectItem key={a} value={a}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </fieldset>

          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-[13px] font-medium">{t("exportFormat")}</legend>
            <div role="radiogroup" className="grid grid-cols-2 gap-2">
              {[
                { v: "pdf" as const, label: t("pdf"), icon: FileText },
                { v: "xlsx" as const, label: t("excel"), icon: FileSpreadsheet },
              ].map((o) => (
                <button
                  key={o.v}
                  type="button"
                  role="radio"
                  aria-checked={format === o.v}
                  onClick={() => setFormat(o.v)}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
                    format === o.v ? "bg-brand-soft text-brand font-medium ring-1 ring-brand/30" : "bg-muted/60 hover:bg-muted",
                  )}
                >
                  <o.icon className="size-4" />
                  {o.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-[13px] font-medium">{t("exportMontants")}</legend>
            <div role="radiogroup" className="grid grid-cols-2 gap-2">
              {[
                { v: "decimales" as const, label: "150 000,00" },
                { v: "ariary" as const, label: "150 000 Ar" },
              ].map((o) => (
                <button
                  key={o.v}
                  type="button"
                  role="radio"
                  aria-checked={montants === o.v}
                  onClick={() => setMontants(o.v)}
                  className={cn(
                    "tabular rounded-lg px-3 py-2 text-sm transition-colors",
                    montants === o.v ? "bg-brand-soft text-brand font-medium ring-1 ring-brand/30" : "bg-muted/60 hover:bg-muted",
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </fieldset>

          <label className="flex items-center gap-2.5 text-sm">
            <Checkbox checked={annulees} onCheckedChange={(c) => setAnnulees(c === true)} />
            {t("exportAnnulees")}
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOuvert(false)}>
            {t("annulerBouton")}
          </Button>
          <Button asChild onClick={() => setOuvert(false)}>
            <a href={lien()} download>
              <Download /> {t("telecharger")}
            </a>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
