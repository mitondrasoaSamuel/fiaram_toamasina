"use server";

import { revalidatePath } from "next/cache";
import { ForbiddenError } from "@/lib/errors";
import { lireMarque } from "@/modules/administration/parametres";
import { actionProtegee } from "@/modules/auth/garde-action";
import { peut } from "@/modules/auth/permissions";
import { publierChangement } from "@/modules/temps-reel/publier";
import { billetterieService as svc } from ".";
import type { TicketImprimable } from "./service";
import {
  ajouterTypeSchema,
  archiverEvenementSchema,
  attributionSchema,
  billetsPersonneSchema,
  consommerSchema,
  trancheResponsableSchema,
  evenementSchema,
  modifierEvenementSchema,
  reimpressionSchema,
  selectionBilletsSchema,
  versementSchema,
} from "./schemas";

const rafraichir = () => {
  revalidatePath("/billetterie", "layout");
  revalidatePath("/comptabilite", "layout");
  void publierChangement();
};

export type ImpressionTickets = {
  tickets: TicketImprimable[];
  marque: { nom: string; sousTitre: string | null; pied: string | null };
};

async function avecMarque(tickets: TicketImprimable[]): Promise<ImpressionTickets> {
  const m = await lireMarque();
  return { tickets, marque: { nom: m.nomEglise, sousTitre: m.sousTitre, pied: m.piedTicket } };
}

export async function creerEvenementAction(entree: unknown) {
  const r = await actionProtegee("billet.evenements.gerer", evenementSchema, entree, async (d, u) => {
    const e = await svc.creerEvenement(d, u.id);
    return { id: e.id };
  });
  if (r.ok) rafraichir();
  return r;
}

export async function modifierEvenementAction(entree: unknown) {
  const r = await actionProtegee("billet.evenements.gerer", modifierEvenementSchema, entree, async (d, u) => {
    await svc.modifierEvenement(d, u.id);
    return null;
  });
  if (r.ok) rafraichir();
  return r;
}

export async function ajouterTypeAction(entree: unknown) {
  const r = await actionProtegee("billet.evenements.gerer", ajouterTypeSchema, entree, async (d, u) => {
    await svc.ajouterType(d, u.id);
    return null;
  });
  if (r.ok) rafraichir();
  return r;
}

export async function archiverEvenementAction(entree: unknown) {
  const r = await actionProtegee("billet.evenements.gerer", archiverEvenementSchema, entree, async (d, u) => {
    const versement = await svc.archiverEvenement(
      d.id,
      d.archive,
      u.id,
      d.archive ? { nom: d.nom!, signature: d.signature!, remarque: d.remarque } : undefined,
    );
    return versement;
  });
  if (r.ok) rafraichir();
  return r;
}

export async function attribuerAction(entree: unknown) {
  const r = await actionProtegee("billet.attribuer", attributionSchema, entree, async (d, u) => {
    // Marquer payé à l'attribution suppose aussi le droit d'encaisser.
    if (d.payer && !peut(u.roles, "billet.encaisser")) throw new ForbiddenError();
    return svc.attribuer(d, u.id);
  });
  if (r.ok) rafraichir();
  return r;
}

export async function billetsPersonneAction(entree: unknown) {
  return actionProtegee("billet.lire", billetsPersonneSchema, entree, (d) => svc.billetsPersonne(d.evenementId, d.personneId));
}

export async function payerAction(entree: unknown) {
  const r = await actionProtegee("billet.encaisser", selectionBilletsSchema, entree, (d, u) => svc.payer(d.evenementId, d.billetIds, u.id));
  if (r.ok) rafraichir();
  return r;
}

export async function retirerAction(entree: unknown) {
  const r = await actionProtegee("billet.retirer", selectionBilletsSchema, entree, (d, u) => svc.retirer(d.evenementId, d.billetIds, u.id));
  if (r.ok) rafraichir();
  return r;
}

export async function consommerAction(entree: unknown) {
  const r = await actionProtegee("billet.consommer", consommerSchema, entree, async (d, u) =>
    avecMarque(await svc.consommer(d.evenementId, d.billetIds, u.id, { nonPayes: d.nonPayes })),
  );
  if (r.ok) rafraichir();
  return r;
}

export async function reimprimerAction(entree: unknown) {
  return actionProtegee("billet.reimprimer", reimpressionSchema, entree, async (d, u) => avecMarque(await svc.reimprimer(d.billetIds, u.id)));
}

/** Confie une tranche de billets à un responsable, qui les vend. */
export async function assignerResponsableAction(entree: unknown) {
  const r = await actionProtegee("billet.attribuer", trancheResponsableSchema, entree, (d, u) => svc.assignerResponsable(d, u.id));
  if (r.ok) rafraichir();
  return r;
}

/** Reprend une tranche à un responsable. */
export async function retirerResponsableAction(entree: unknown) {
  const r = await actionProtegee("billet.attribuer", trancheResponsableSchema, entree, (d, u) => svc.retirerResponsable(d, u.id));
  if (r.ok) rafraichir();
  return r;
}

export async function verserAction(entree: unknown) {
  const r = await actionProtegee("billet.verser", versementSchema, entree, (d, u) =>
    svc.verser(d.evenementId, u.id, { nom: d.nom, signature: d.signature, remarque: d.remarque }),
  );
  if (r.ok) rafraichir();
  return r;
}
