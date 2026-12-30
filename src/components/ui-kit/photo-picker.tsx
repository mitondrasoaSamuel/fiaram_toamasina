"use client";

import { useRef } from "react";
import { useTranslations } from "next-intl";
import { Camera, Trash2, User } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * Choix d'une photo : redimensionnée dans le navigateur (côté max 400 px,
 * JPEG) avant envoi, pour rester légère même prise au téléphone.
 */
export function PhotoPicker({
  apercu,
  onChange,
  label,
}: {
  apercu: string | null;
  onChange: (dataUrl: string | "") => void;
  label: string;
}) {
  const t = useTranslations("personnes");
  const tErr = useTranslations("errors");
  const input = useRef<HTMLInputElement>(null);

  const choisir = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return void toast.error(tErr("formatImage"));
    try {
      onChange(await redimensionner(f, 400));
    } catch {
      toast.error(tErr("formatImage"));
    }
  };

  return (
    <div className="flex items-center gap-4">
      <span className="bg-muted grid size-20 shrink-0 place-items-center overflow-hidden rounded-full border">
        {apercu ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={apercu} alt="" className="size-full object-cover" />
        ) : (
          <User className="text-muted-foreground size-8" strokeWidth={1.5} />
        )}
      </span>
      <div className="flex flex-wrap gap-2">
        <input
          ref={input}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          aria-label={label}
          onChange={(e) => void choisir(e.target.files?.[0])}
        />
        <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
          <Camera className="size-4" /> {apercu ? t("changerPhoto") : t("ajouterPhoto")}
        </Button>
        {apercu ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onChange("");
              if (input.current) input.current.value = "";
            }}
          >
            <Trash2 className="size-4" /> {t("retirerPhoto")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

async function redimensionner(f: File, cote: number): Promise<string> {
  const bitmap = await createImageBitmap(f);
  const ratio = Math.min(1, cote / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * ratio);
  canvas.height = Math.round(bitmap.height * ratio);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}
