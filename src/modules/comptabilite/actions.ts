"use server";

import { revalidatePath } from "next/cache";
import { actionProtegee } from "@/modules/auth/garde-action";
import { publierChangement } from "@/modules/temps-reel/publier";
import { comptaService as svc } from ".";
import { annulationSchema, basculerMotifSchema, motifSchema, renommerMotifSchema, saisieSchema } from "./schemas";

const rafraichir = () => {
  revalidatePath("/comptabilite", "layout");
  void publierChangement();
};

export async function saisirOperationAction(entree: unknown) {
  // La permission dépend du sens : encaisser ou décaisser.
  const type = entree && typeof entree === "object" && "type" in entree ? entree.type : null;
  const permission = type === "D" ? "compta.decaisser" : "compta.encaisser";
  const r = await actionProtegee(permission, saisieSchema, entree, (d, u) => svc.saisir(d, u.id));
  if (r.ok) rafraichir();
  return r;
}

export async function annulerOperationAction(entree: unknown) {
  const r = await actionProtegee("compta.annuler", annulationSchema, entree, async (d, u) => {
    await svc.annuler(d.id, d.motif, u.id);
    return null;
  });
  if (r.ok) rafraichir();
  return r;
}

export async function creerMotifAction(entree: unknown) {
  const r = await actionProtegee("compta.motifs.gerer", motifSchema, entree, async (d, u) => {
    await svc.creerMotif(d.libelle, u.id);
    return null;
  });
  if (r.ok) rafraichir();
  return r;
}

export async function renommerMotifAction(entree: unknown) {
  const r = await actionProtegee("compta.motifs.gerer", renommerMotifSchema, entree, async (d, u) => {
    await svc.renommerMotif(d.id, d.libelle, u.id);
    return null;
  });
  if (r.ok) rafraichir();
  return r;
}

export async function basculerMotifAction(entree: unknown) {
  const r = await actionProtegee("compta.motifs.gerer", basculerMotifSchema, entree, async (d, u) => {
    await svc.basculerMotif(d.id, d.actif, u.id);
    return null;
  });
  if (r.ok) rafraichir();
  return r;
}
