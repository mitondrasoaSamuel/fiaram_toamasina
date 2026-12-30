"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/** Lien de retour vers la connexion (pages de réinitialisation). */
export function RetourConnexion({ label }: { label: string }) {
  return (
    <Link
      href="/connexion"
      className="text-muted-foreground hover:text-foreground inline-flex items-center justify-center gap-1.5 text-sm"
    >
      <ArrowLeft className="size-4" /> {label}
    </Link>
  );
}
