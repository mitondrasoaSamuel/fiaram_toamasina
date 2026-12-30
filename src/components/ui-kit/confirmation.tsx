"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

/** Bouton qui demande confirmation avant d'exécuter une action. */
export function Confirmation({
  declencheur,
  titre,
  description,
  libelleConfirmer,
  destructif,
  onConfirmer,
}: {
  declencheur: React.ReactNode;
  titre: string;
  description: React.ReactNode;
  libelleConfirmer: string;
  destructif?: boolean;
  onConfirmer: () => Promise<boolean | void>;
}) {
  const tc = useTranslations("common");
  const [ouvert, setOuvert] = useState(false);
  const [enCours, demarrer] = useTransition();
  return (
    <AlertDialog open={ouvert} onOpenChange={setOuvert}>
      <AlertDialogTrigger asChild>{declencheur}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titre}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={enCours}>{tc("cancel")}</AlertDialogCancel>
          <Button
            variant={destructif ? "destructive" : "default"}
            disabled={enCours}
            onClick={() =>
              demarrer(async () => {
                const r = await onConfirmer();
                if (r !== false) setOuvert(false);
              })
            }
          >
            {enCours ? <Loader2 className="size-4 animate-spin" /> : null}
            {libelleConfirmer}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
