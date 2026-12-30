import { Church } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Marque } from "@/modules/administration/parametres/service";

/** Logo de l'église (ou icône par défaut). */
export function EgliseLogo({ marque, className }: { marque: Marque; className?: string }) {
  if (marque.aUnLogo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/api/fichiers/logo?v=${marque.version}`}
        alt=""
        className={cn("size-9 rounded-lg object-contain", className)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "bg-brand text-primary-foreground grid size-9 place-items-center rounded-lg",
        className,
      )}
    >
      <Church className="size-[55%]" strokeWidth={1.75} />
    </span>
  );
}
