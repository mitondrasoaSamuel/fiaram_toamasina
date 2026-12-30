"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Archive, ArchiveRestore } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Confirmation } from "@/components/ui-kit/confirmation";
import { useTErreur } from "@/components/form/field";
import { archiverPersonneAction, restaurerPersonneAction } from "../actions";

export function ArchiverBouton({ id, nom, archivee }: { id: string; nom: string; archivee: boolean }) {
  const t = useTranslations("personnes");
  const tErr = useTErreur();
  const router = useRouter();

  if (archivee) {
    return (
      <Button
        variant="outline"
        onClick={async () => {
          const r = await restaurerPersonneAction({ id });
          if (!r.ok) return void toast.error(tErr(r.error));
          toast.success(t("restaureeOk"));
          router.refresh();
        }}
      >
        <ArchiveRestore className="size-4" /> {t("restaurer")}
      </Button>
    );
  }
  return (
    <Confirmation
      declencheur={
        <Button variant="outline">
          <Archive className="size-4" /> {t("archiver")}
        </Button>
      }
      titre={t("archiverTitre", { nom })}
      description={t("archiverTexte")}
      libelleConfirmer={t("archiver")}
      onConfirmer={async () => {
        const r = await archiverPersonneAction({ id });
        if (!r.ok) {
          toast.error(tErr(r.error));
          return false;
        }
        toast.success(t("archiveeOk"));
        router.refresh();
      }}
    />
  );
}
