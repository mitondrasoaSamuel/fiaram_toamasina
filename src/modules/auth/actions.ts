"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { redirect } from "next/navigation";
import { executer } from "@/lib/action";
import { changerMotDePasseSchema } from "@/modules/administration/utilisateurs/schemas";
import { publierChangement } from "@/modules/temps-reel/publier";
import { actionConnectee } from "./garde-action";
import { PHOTO_PROFIL_MAX } from "./service";
import { connexionSchema, reinitialiserSchema } from "./schemas";
import { espacesAccessibles, type Espace } from "./permissions";
import {
  authService,
  effacerCookieSession,
  lireJeton,
  metaRequete,
  poserCookieSession,
} from "./session";

export async function connexionAction(entree: unknown) {
  return executer(connexionSchema, entree, async (d) => {
    const { jeton, utilisateur } = await authService.connecter(d, await metaRequete());
    await poserCookieSession(jeton);
    const espaces = espacesAccessibles(utilisateur.roles);
    // Un seul espace : on y va directement.
    const seul: Espace | undefined = espaces.length === 1 ? espaces[0] : undefined;
    const destination = seul ? `/${seul}` : "/espace";
    return { destination, langue: utilisateur.langue };
  });
}

export async function deconnexionAction() {
  await authService.deconnecter(await lireJeton(), await metaRequete());
  await effacerCookieSession();
  redirect("/connexion");
}

export async function reinitialiserAction(entree: unknown) {
  return executer(reinitialiserSchema, entree, async (d) => {
    await authService.reinitialiser(d.jeton, d.motDePasse, await metaRequete());
    return null;
  });
}

export async function changerMotDePasseAction(entree: unknown) {
  return actionConnectee(changerMotDePasseSchema, entree, async (d, u) => {
    await authService.changerMotDePasse(u.id, d.actuel, d.nouveau, await lireJeton(), await metaRequete());
    return null;
  });
}

export async function changerPhotoAction(entree: unknown) {
  const r = await actionConnectee(
    z.object({ photo: z.string().max(Math.ceil((PHOTO_PROFIL_MAX * 4) / 3) + 100, "fichierTropGros") }),
    entree,
    async (d, u) => {
      await authService.changerPhoto(u.id, d.photo);
      return null;
    },
  );
  if (r.ok) {
    revalidatePath("/", "layout");
    void publierChangement();
  }
  return r;
}
