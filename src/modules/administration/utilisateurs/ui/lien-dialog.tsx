"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/** Affiche un lien de réinitialisation / d'activation à transmettre. */
export function LienDialog({
  lien,
  nom,
  heures,
  onClose,
}: {
  lien: string | null;
  nom: string;
  heures: number;
  onClose: () => void;
}) {
  const t = useTranslations("utilisateurs");
  const tc = useTranslations("common");
  const [copie, setCopie] = useState(false);
  return (
    <Dialog open={!!lien} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("lienTitre")}</DialogTitle>
          <DialogDescription>
            {t("lienTexte", { nom })} {t("lienValidite", { heures })}
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Input readOnly value={lien ?? ""} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} aria-label={t("lienTitre")} />
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              if (!lien) return;
              await navigator.clipboard.writeText(lien);
              setCopie(true);
              setTimeout(() => setCopie(false), 2000);
            }}
          >
            {copie ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copie ? tc("copied") : tc("copy")}
          </Button>
        </div>
        <DialogFooter>
          <Button onClick={onClose}>{tc("close")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
