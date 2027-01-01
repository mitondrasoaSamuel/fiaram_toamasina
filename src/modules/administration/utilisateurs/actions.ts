"use server";

import { revalidatePath } from "next/cache";
import { actionProtegee } from "@/modules/auth/garde-action";
import { publierChangement } from "@/modules/temps-reel/publier";
import { baseUrl, utilisateursService as svc } from ".";
import {
  basculerActifSchema,
  creerUtilisateurSchema,
  idUtilisateurSchema,
  modifierUtilisateurSchema,
} from "./schemas";

const rafraichir = () => {
  revalidatePath("/administration/utilisateurs");
  void publierChangement();
};

export async function creerUtilisateurAction(entree: unknown) {
  const r = await actionProtegee("admin.utilisateurs", creerUtilisateurSchema, entree, (d, u) =>
    svc.creer(d, u.id, baseUrl()),
  );
  if (r.ok) rafraichir();
  return r;
}

export async function modifierUtilisateurAction(entree: unknown) {
  const r = await actionProtegee("admin.utilisateurs", modifierUtilisateurSchema, entree, (d, u) => svc.modifier(d, u.id));
  if (r.ok) rafraichir();
  return r;
}

export async function basculerUtilisateurAction(entree: unknown) {
  const r = await actionProtegee("admin.utilisateurs", basculerActifSchema, entree, (d, u) =>
    svc.basculerActif(d.id, d.actif, u.id),
  );
  if (r.ok) rafraichir();
  return r;
}

export async function lienReinitialisationAction(entree: unknown) {
  return actionProtegee("admin.utilisateurs", idUtilisateurSchema, entree, (d, u) =>
    svc.lienReinitialisation(d.id, u.id, baseUrl()),
  );
}
