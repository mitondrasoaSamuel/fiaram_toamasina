"use client";

import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Eraser, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Format de l'image enregistrée (3:1), quelle que soit la zone de saisie. */
const LARGEUR = 600;
const HAUTEUR = 200;
const ENCRE = "#0f1f3d"; // encre sombre, lisible à l'impression

/** Téléphones et tablettes : la signature se fait dans une fenêtre agrandie. */
const PETIT_ECRAN = "(max-width: 1023px), (pointer: coarse)";
const surPetitEcran = (notifier: () => void) => {
  const m = window.matchMedia(PETIT_ECRAN);
  m.addEventListener("change", notifier);
  return () => m.removeEventListener("change", notifier);
};

/** Surface de dessin (souris, stylet ou doigt). */
function Toile({
  ref,
  label,
  className,
  onTrait,
}: {
  ref: React.RefCallback<HTMLCanvasElement> | React.RefObject<HTMLCanvasElement | null>;
  label: string;
  className: string;
  /** Appelé à la fin de chaque trait. */
  onTrait: (toile: HTMLCanvasElement) => void;
}) {
  const dernier = useRef<{ x: number; y: number } | null>(null);

  /** Position dans les pixels de la toile, et épaisseur de trait à son échelle. */
  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget;
    const r = c.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * c.width,
      y: ((e.clientY - r.top) / r.height) * c.height,
      epaisseur: 2.2 * (c.width / r.width),
    };
  };
  const finir = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dernier.current) return;
    dernier.current = null;
    onTrait(e.currentTarget);
  };

  return (
    <canvas
      ref={ref}
      width={LARGEUR}
      height={HAUTEUR}
      role="img"
      aria-label={label}
      className={cn("w-full touch-none rounded-lg border-2 border-dashed bg-white", className)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const p = point(e);
        dernier.current = p;
        const ctx = e.currentTarget.getContext("2d")!;
        ctx.fillStyle = ENCRE;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.epaisseur / 2, 0, Math.PI * 2);
        ctx.fill();
      }}
      onPointerMove={(e) => {
        if (!dernier.current) return;
        const p = point(e);
        const ctx = e.currentTarget.getContext("2d")!;
        ctx.strokeStyle = ENCRE;
        ctx.lineWidth = p.epaisseur;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(dernier.current.x, dernier.current.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        dernier.current = p;
      }}
      onPointerUp={finir}
      onPointerCancel={finir}
    />
  );
}

/** Rogne les marges vides et place le tracé au centre d'une image 3:1, sans le déformer. */
function recadrer(toile: HTMLCanvasElement): string | null {
  const { width: w, height: h } = toile;
  const pixels = toile.getContext("2d")!.getImageData(0, 0, w, h).data;
  let x1 = w, y1 = h, x2 = -1, y2 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (pixels[(y * w + x) * 4 + 3]) {
        if (x < x1) x1 = x;
        if (x > x2) x2 = x;
        if (y < y1) y1 = y;
        if (y > y2) y2 = y;
      }
    }
  }
  if (x2 < 0) return null;
  const sortie = document.createElement("canvas");
  sortie.width = LARGEUR;
  sortie.height = HAUTEUR;
  const marge = 10;
  const l = x2 - x1 + 1;
  const ht = y2 - y1 + 1;
  const echelle = Math.min((LARGEUR - 2 * marge) / l, (HAUTEUR - 2 * marge) / ht, 1);
  sortie
    .getContext("2d")!
    .drawImage(toile, x1, y1, l, ht, (LARGEUR - l * echelle) / 2, (HAUTEUR - ht * echelle) / 2, l * echelle, ht * echelle);
  return sortie.toDataURL("image/png");
}

const effacerToile = (c: HTMLCanvasElement | null) => c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);

/**
 * Zone de signature. Renvoie un PNG en data URL, ou null quand elle est vide.
 * Sur petit écran, la toucher ouvre une grande surface de signature.
 */
export function SignaturePad({
  onChange,
  label,
  libelleEffacer,
  invalide,
}: {
  onChange: (png: string | null) => void;
  label: string;
  libelleEffacer: string;
  invalide?: boolean;
}) {
  const t = useTranslations("signature");
  const tc = useTranslations("common");
  const agrandir = useSyncExternalStore(surPetitEcran, () => window.matchMedia(PETIT_ECRAN).matches, () => false);
  const petite = useRef<HTMLCanvasElement>(null);
  const grande = useRef<HTMLCanvasElement | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [trace, setTrace] = useState(false);
  const bordure = invalide ? "border-destructive" : "border-input";

  // La grande toile prend la taille réelle de la fenêtre, pour un trait net.
  const preparerGrande = useCallback((c: HTMLCanvasElement | null) => {
    grande.current = c;
    if (!c) return;
    const densite = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(c.clientWidth * densite);
    c.height = Math.round(c.clientHeight * densite);
  }, []);

  const changer = (png: string | null) => {
    setImage(png);
    onChange(png);
  };

  return (
    <div className="grid grid-cols-1 gap-2">
      {agrandir ? (
        <button
          type="button"
          onClick={() => {
            setTrace(false);
            setOuvert(true);
          }}
          className={cn("relative grid aspect-[3/1] w-full place-items-center rounded-lg border-2 border-dashed bg-white", bordure)}
        >
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element -- image locale en data URL
            <img src={image} alt={t("apercu")} className="absolute inset-0 size-full object-contain" />
          ) : (
            <span className="flex items-center gap-2 text-sm text-neutral-500">
              <Maximize2 className="size-4" /> {t("toucher")}
            </span>
          )}
        </button>
      ) : (
        <Toile ref={petite} label={label} className={cn("aspect-[3/1]", bordure)} onTrait={(c) => changer(c.toDataURL("image/png"))} />
      )}
      <div className="flex items-center justify-between">
        <span className="text-muted-foreground text-xs">{label}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            effacerToile(petite.current);
            changer(null);
          }}
        >
          <Eraser className="size-4" /> {libelleEffacer}
        </Button>
      </div>

      <Dialog open={ouvert} onOpenChange={setOuvert}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t("titre")}</DialogTitle>
            <DialogDescription>{label}</DialogDescription>
          </DialogHeader>
          <Toile ref={preparerGrande} label={t("zone")} className="border-input h-[55dvh]" onTrait={() => setTrace(true)} />
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                effacerToile(grande.current);
                setTrace(false);
              }}
            >
              <Eraser className="size-4" /> {libelleEffacer}
            </Button>
            <Button type="button" variant="outline" onClick={() => setOuvert(false)}>
              {tc("cancel")}
            </Button>
            <Button
              type="button"
              disabled={!trace}
              onClick={() => {
                if (grande.current) changer(recadrer(grande.current));
                setOuvert(false);
              }}
            >
              {t("valider")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
