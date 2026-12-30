"use client";

import { useEffect, useRef } from "react";
import { Eraser } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LARGEUR = 600;
const HAUTEUR = 200;

/**
 * Zone de signature (souris, stylet ou doigt). Renvoie un PNG en data URL,
 * ou null quand la zone est vide.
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
  const canvas = useRef<HTMLCanvasElement>(null);
  const trace = useRef(false);
  const vide = useRef(true);
  const dernier = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0f1f3d"; // encre sombre, lisible à l'impression
  }, []);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * LARGEUR, y: ((e.clientY - r.top) / r.height) * HAUTEUR };
  };

  const effacer = () => {
    canvas.current?.getContext("2d")?.clearRect(0, 0, LARGEUR, HAUTEUR);
    vide.current = true;
    onChange(null);
  };

  return (
    <div className="grid gap-2">
      <canvas
        ref={canvas}
        width={LARGEUR}
        height={HAUTEUR}
        role="img"
        aria-label={label}
        className={cn(
          "aspect-[3/1] w-full touch-none rounded-lg border-2 border-dashed bg-white",
          invalide ? "border-destructive" : "border-input",
        )}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          trace.current = true;
          dernier.current = point(e);
          const ctx = e.currentTarget.getContext("2d")!;
          const p = dernier.current;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.3, 0, Math.PI * 2);
          ctx.fillStyle = "#0f1f3d";
          ctx.fill();
        }}
        onPointerMove={(e) => {
          if (!trace.current || !dernier.current) return;
          const ctx = e.currentTarget.getContext("2d")!;
          const p = point(e);
          ctx.beginPath();
          ctx.moveTo(dernier.current.x, dernier.current.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          dernier.current = p;
          vide.current = false;
        }}
        onPointerUp={(e) => {
          if (!trace.current) return;
          trace.current = false;
          dernier.current = null;
          vide.current = false;
          onChange(e.currentTarget.toDataURL("image/png"));
        }}
      />
      <div className="flex items-center justify-between">
        <span className="text-muted-foreground text-xs">{label}</span>
        <Button type="button" variant="ghost" size="sm" onClick={effacer}>
          <Eraser className="size-4" /> {libelleEffacer}
        </Button>
      </div>
    </div>
  );
}
