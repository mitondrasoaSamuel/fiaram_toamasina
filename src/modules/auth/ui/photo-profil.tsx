"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { PhotoPicker } from "@/components/ui-kit/photo-picker";
import { useTErreur } from "@/components/form/field";
import { changerPhotoAction } from "../actions";

/** Photo de profil : enregistrée dès qu'elle est choisie (ou retirée). */
export function PhotoProfil({ photo }: { photo: string | null }) {
  const t = useTranslations("profil");
  const tErr = useTErreur();
  const router = useRouter();
  const [apercu, setApercu] = useState(photo);
  const [enCours, demarrer] = useTransition();
  return (
    <div className="flex items-center gap-3">
      <PhotoPicker
        label={t("photo")}
        apercu={apercu}
        onChange={(v) =>
          demarrer(async () => {
            const avant = apercu;
            setApercu(v || null);
            const r = await changerPhotoAction({ photo: v });
            if (!r.ok) {
              setApercu(avant);
              return void toast.error(tErr(r.error));
            }
            toast.success(v ? t("photoEnregistree") : t("photoRetiree"));
            router.refresh();
          })
        }
      />
      {enCours ? <Loader2 className="text-muted-foreground size-4 animate-spin" /> : null}
    </div>
  );
}
