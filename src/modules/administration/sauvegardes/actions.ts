"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { DomainError } from "@/lib/errors";
import { actionProtegee } from "@/modules/auth/garde-action";
import { publierChangement } from "@/modules/temps-reel/publier";
import { dossierInscriptible, sauvegarderMaintenant } from "./service";

export async function sauvegarderAction() {
  const r = await actionProtegee("admin.sauvegardes", z.object({}), {}, async (_d, u) => {
    if (!(await dossierInscriptible())) throw new DomainError("sauvegardeIndisponible");
    let nom: string;
    try {
      nom = await sauvegarderMaintenant();
    } catch {
      throw new DomainError("sauvegardeEchec");
    }
    await audit(db, { utilisateurId: u.id, action: "admin.sauvegarde.creer", entite: "Sauvegarde", entiteId: nom });
    return { nom };
  });
  if (r.ok) {
    revalidatePath("/administration/import");
    void publierChangement();
  }
  return r;
}
