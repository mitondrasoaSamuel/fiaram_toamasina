"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { DatabaseBackup, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useTErreur } from "@/components/form/field";
import { sauvegarderAction } from "../actions";

export function SauvegarderBouton() {
  const t = useTranslations("import");
  const tErr = useTErreur();
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={enCours}
      onClick={() =>
        demarrer(async () => {
          const r = await sauvegarderAction();
          if (!r.ok) return void toast.error(tErr(r.error));
          toast.success(t("sauvegardeOk", { nom: r.data.nom }));
          router.refresh();
        })
      }
    >
      {enCours ? <Loader2 className="animate-spin" /> : <DatabaseBackup />}
      {enCours ? t("sauvegardeEnCours") : t("sauvegarder")}
    </Button>
  );
}
