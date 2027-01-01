"use server";

import { revalidatePath } from "next/cache";
import { actionProtegee } from "@/modules/auth/garde-action";
import { publierChangement } from "@/modules/temps-reel/publier";
import { personnesService as svc } from ".";
import {
  basculerSampanaSchema,
  creationRapideSchema,
  idSchema,
  modifierPersonneSchema,
  personneSchema,
  rechercheRapideSchema,
  renommerSampanaSchema,
  sampanaSchema,
} from "./schemas";

const rafraichir = () => {
  revalidatePath("/personnes", "layout");
  void publierChangement();
};

export async function creerPersonneAction(entree: unknown) {
  const r = await actionProtegee("personnes.ecrire", personneSchema, entree, async (d, u) => {
    const p = await svc.creer(d, u.id);
    return { id: p.id };
  });
  if (r.ok) rafraichir();
  return r;
}

export async function modifierPersonneAction(entree: unknown) {
  const r = await actionProtegee("personnes.ecrire", modifierPersonneSchema, entree, async (d, u) => {
    await svc.modifier(d, u.id);
    return null;
  });
  if (r.ok) rafraichir();
  return r;
}

export async function creerPersonneRapideAction(entree: unknown) {
  const r = await actionProtegee("personnes.ecrire", creationRapideSchema, entree, (d, u) => svc.creerRapide(d, u.id));
  if (r.ok) rafraichir();
  return r;
}

export async function rechercherPersonnesAction(entree: unknown) {
  return actionProtegee("personnes.lire", rechercheRapideSchema, entree, (d) => svc.rechercherRapide(d.q));
}

export async function archiverPersonneAction(entree: unknown) {
  const r = await actionProtegee("personnes.archiver", idSchema, entree, (d, u) => svc.archiver(d.id, u.id));
  if (r.ok) rafraichir();
  return r;
}

export async function restaurerPersonneAction(entree: unknown) {
  const r = await actionProtegee("personnes.archiver", idSchema, entree, (d, u) => svc.restaurer(d.id, u.id));
  if (r.ok) rafraichir();
  return r;
}

export async function creerSampanaAction(entree: unknown) {
  const r = await actionProtegee("personnes.sampana", sampanaSchema, entree, async (d, u) => {
    await svc.creerSampana(d.libelle, u.id);
    return null;
  });
  if (r.ok) rafraichir();
  return r;
}

export async function renommerSampanaAction(entree: unknown) {
  const r = await actionProtegee("personnes.sampana", renommerSampanaSchema, entree, (d, u) =>
    svc.renommerSampana(d.id, d.libelle, u.id),
  );
  if (r.ok) rafraichir();
  return r;
}

export async function basculerSampanaAction(entree: unknown) {
  const r = await actionProtegee("personnes.sampana", basculerSampanaSchema, entree, (d, u) =>
    svc.basculerSampana(d.id, d.actif, u.id),
  );
  if (r.ok) rafraichir();
  return r;
}
