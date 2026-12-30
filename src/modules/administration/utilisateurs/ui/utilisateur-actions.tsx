"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { KeyRound, MoreHorizontal, Pencil, Power, PowerOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTErreur } from "@/components/form/field";
import { basculerUtilisateurAction, lienReinitialisationAction } from "../actions";
import { LienDialog } from "./lien-dialog";
import { UtilisateurFormDialog, type UtilisateurEdite } from "./utilisateur-form-dialog";

export function UtilisateurActions({ utilisateur, actif, soiMeme }: { utilisateur: UtilisateurEdite; actif: boolean; soiMeme: boolean }) {
  const t = useTranslations("utilisateurs");
  const tc = useTranslations("common");
  const tErr = useTErreur();
  const router = useRouter();
  const [lien, setLien] = useState<string | null>(null);
  const [confirmer, setConfirmer] = useState(false);

  const basculer = async (nouvelEtat: boolean) => {
    const r = await basculerUtilisateurAction({ id: utilisateur.id, actif: nouvelEtat });
    if (!r.ok) return void toast.error(tErr(r.error));
    toast.success(nouvelEtat ? t("reactive") : t("desactive"));
    router.refresh();
  };

  return (
    <div className="flex justify-end gap-1">
      <UtilisateurFormDialog
        utilisateur={utilisateur}
        declencheur={
          <Button variant="ghost" size="icon" aria-label={`${tc("edit")} ${utilisateur.nom}`}>
            <Pencil className="size-4" />
          </Button>
        }
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`${tc("actions")} ${utilisateur.nom}`}>
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {actif ? (
            <DropdownMenuItem
              onSelect={async () => {
                const r = await lienReinitialisationAction({ id: utilisateur.id });
                if (!r.ok) return void toast.error(tErr(r.error));
                setLien(r.data);
              }}
            >
              <KeyRound className="size-4" /> {t("genererLien")}
            </DropdownMenuItem>
          ) : null}
          {!soiMeme ? (
            <>
              <DropdownMenuSeparator />
              {actif ? (
                <DropdownMenuItem variant="destructive" onSelect={() => setConfirmer(true)}>
                  <PowerOff className="size-4" /> {t("desactiver")}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={() => void basculer(true)}>
                  <Power className="size-4" /> {t("reactiver")}
                </DropdownMenuItem>
              )}
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirmer} onOpenChange={setConfirmer}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("desactiverTitre", { nom: utilisateur.nom })}</AlertDialogTitle>
            <AlertDialogDescription>{t("desactiverTexte")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tc("cancel")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void basculer(false)}>
              {t("desactiver")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <LienDialog lien={lien} nom={utilisateur.nom} heures={1} onClose={() => setLien(null)} />
    </div>
  );
}
