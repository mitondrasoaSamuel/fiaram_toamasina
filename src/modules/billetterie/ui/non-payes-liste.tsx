"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useTErreur } from "@/components/form/field";
import { formatAriary } from "@/lib/money";
import { payerAction } from "../actions";
import { ActionsBillet, type BilletAction } from "./responsables";

export type BilletNonPaye = BilletAction & {
  detail: string;
};

export function NonPayesListe({
  evenementId,
  billets,
  droits,
}: {
  evenementId: string;
  billets: BilletNonPaye[];
  droits: { encaisser: boolean; consommer: boolean };
}) {
  const t = useTranslations("billets");
  const tErr = useTErreur();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [choisis, setChoisis] = useState<string[]>([]);
  const [enCours, demarrer] = useTransition();

  const visibles = useMemo(() => {
    const terme = q.trim().toLowerCase();
    if (!terme) return billets;
    return billets.filter((b) => `${b.numero} ${b.acheteur ?? ""} ${b.responsable ?? ""}`.toLowerCase().includes(terme));
  }, [billets, q]);

  const idsVisibles = visibles.map((b) => b.id);
  const selection = choisis.filter((id) => idsVisibles.includes(id));
  const tous = idsVisibles.length > 0 && selection.length === idsVisibles.length;
  const montant = visibles.filter((b) => selection.includes(b.id)).reduce((s, b) => s + b.prix, 0);

  const basculer = (id: string, actif: boolean) =>
    setChoisis((prev) => (actif ? [...new Set([...prev, id])] : prev.filter((x) => x !== id)));

  const payer = () =>
    demarrer(async () => {
      const r = await payerAction({ evenementId, billetIds: selection });
      if (!r.ok) return void toast.error(tErr(r.error, r.params));
      toast.success(t("encaissePlusieurs", { n: selection.length, montant: formatAriary(r.data.montant) }));
      setChoisis([]);
      router.refresh();
    });

  return (
    <div className="mt-3 grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("nonPayesRecherche")} className="bg-card pl-8" />
        </label>
        {droits.encaisser ? (
          <Button disabled={selection.length === 0 || enCours} onClick={payer}>
            {enCours ? <Loader2 className="animate-spin" /> : null}
            {t("encaisserSelection", { n: selection.length, montant: formatAriary(montant) })}
          </Button>
        ) : null}
      </div>
      {droits.encaisser ? (
        <label className="flex items-center gap-2 px-1 text-sm">
          <Checkbox checked={tous} onCheckedChange={(v) => setChoisis(v === true ? idsVisibles : [])} />
          {t("toutSelectionner")}
        </label>
      ) : null}
      {visibles.length === 0 ? (
        <p className="text-muted-foreground px-1 text-sm">{t("nonPayesAucun")}</p>
      ) : (
        <ul className="bg-card divide-background divide-y rounded-xl">
          {visibles.map((b) => (
            <li key={b.id} className="flex items-center gap-3 px-3.5 py-2.5">
              {droits.encaisser ? (
                <Checkbox checked={selection.includes(b.id)} onCheckedChange={(v) => basculer(b.id, v === true)} aria-label={t("choisirBillet", { numero: b.numero })} />
              ) : null}
              <span className="tabular w-10 shrink-0 font-semibold">{b.numero}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                  {t("aReclamer")} {b.acheteur ?? b.responsable}
                </span>
                <span className="text-muted-foreground block truncate text-xs">{b.detail}</span>
              </span>
              <span className="tabular text-destructive shrink-0 text-sm font-semibold">{formatAriary(b.prix)}</span>
              <ActionsBillet evenementId={evenementId} billet={b} droits={droits} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
