"use client";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** « 15000 » → « 15 000 » (espaces simples, chiffres seulement). */
export function formaterSaisieMontant(v: string) {
  const chiffres = v.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 10);
  return chiffres.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/**
 * Champ de montant en ariary : les milliers sont séparés pendant la frappe
 * et « Ar » est affiché à droite. La valeur reste une chaîne (« 15 000 »),
 * relue côté serveur par parseAriary.
 */
export function MontantInput({
  value,
  onChange,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> & { value: string; onChange: (v: string) => void }) {
  return (
    <div className={cn("relative", className)}>
      <Input
        {...props}
        inputMode="numeric"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(formaterSaisieMontant(e.target.value))}
        className="tabular pr-9 text-right"
      />
      <span aria-hidden className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm">
        Ar
      </span>
    </div>
  );
}
