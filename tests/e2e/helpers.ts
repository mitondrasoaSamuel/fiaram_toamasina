import { expect, type Page } from "@playwright/test";
import { MDP_E2E } from "./comptes";

export async function seConnecter(page: Page, identifiant: string, motDePasse = MDP_E2E) {
  await page.goto("/connexion");
  await page.getByLabel("E-mail ou téléphone").fill(identifiant);
  await page.getByLabel("Mot de passe", { exact: true }).fill(motDePasse);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

export async function attendreUrl(page: Page, chemin: string) {
  await expect(page).toHaveURL((u) => new URL(u).pathname === chemin);
}

/** Attend que React ait hydraté l'élément (sinon un événement peut être perdu). */
export async function attendreHydratation(page: Page, selecteur: string) {
  await page.waitForFunction((sel) => {
    const el = document.querySelector(sel);
    return !!el && Object.keys(el).some((k) => k.startsWith("__reactProps"));
  }, selecteur);
}
