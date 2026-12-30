import { cn } from "@/lib/utils";

function initiales(nom: string) {
  return nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

/** Photo de la personne, ou ses initiales. */
export function PersonneAvatar({
  id,
  nom,
  aPhoto,
  version,
  className,
}: {
  id: string;
  nom: string;
  aPhoto: boolean;
  version?: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "bg-brand-soft text-brand grid size-9 shrink-0 place-items-center overflow-hidden rounded-full text-xs font-semibold",
        className,
      )}
      aria-hidden
    >
      {aPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/fichiers/personnes/${id}/photo?v=${version ?? 0}`} alt="" className="size-full object-cover" loading="lazy" />
      ) : (
        initiales(nom)
      )}
    </span>
  );
}
