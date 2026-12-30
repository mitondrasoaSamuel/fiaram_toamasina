"use client";

import { useTranslations } from "next-intl";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui-kit/empty-state";

export default function ErreurApp({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const t = useTranslations("acces");
  const tc = useTranslations("common");
  return (
    <EmptyState
      icon={AlertTriangle}
      title={t("erreur")}
      description={t("erreurTexte")}
      className="py-24"
      action={
        <Button variant="outline" onClick={() => retry()}>
          <RotateCcw className="size-4" /> {tc("retry")}
        </Button>
      }
    />
  );
}
