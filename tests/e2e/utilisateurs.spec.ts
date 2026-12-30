import { expect, test } from "@playwright/test";
import { COMPTES, MDP_NOUVEAU_E2E } from "./comptes";
import { attendreUrl, seConnecter } from "./helpers";

test("l'admin crée un trésorier qui se connecte, puis le désactive", async ({ page, browser }) => {
  // Compte créé avec un numéro de téléphone seulement (unique à chaque lancement).
  const suffixe = String(Date.now()).slice(-7);
  const telephone = `034${suffixe}`;
  const nom = `Ravelo ${suffixe}`;
  await seConnecter(page, COMPTES.admin.email);
  await attendreUrl(page, "/espace");
  await page.goto("/administration/utilisateurs");

  await page.getByRole("button", { name: "Nouvel utilisateur" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("E-mail")).toHaveCount(0);
  await dialog.getByLabel("Nom").fill(nom);
  await dialog.getByLabel("Téléphone").fill(telephone);
  await dialog.getByRole("checkbox", { name: "Trésorier" }).click();
  await dialog.getByRole("radio", { name: "Définir un mot de passe" }).click();
  await dialog.getByLabel("Mot de passe initial").fill(MDP_NOUVEAU_E2E);
  await dialog.getByRole("button", { name: "Créer" }).click();
  await expect(page.getByText(nom)).toBeVisible();

  // Le nouveau compte se connecte dans un autre contexte
  const ctx = await browser.newContext();
  const autre = await ctx.newPage();
  await seConnecter(autre, telephone, MDP_NOUVEAU_E2E);
  await attendreUrl(autre, "/espace");
  await expect(autre.getByRole("link", { name: /Gestion comptable/ })).toBeVisible();

  // Désactivation : sa session est fermée
  const ligne = page.getByRole("listitem").filter({ hasText: nom });
  await ligne.getByRole("button", { name: /^Actions/ }).click();
  await page.getByRole("menuitem", { name: "Désactiver" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Désactiver" }).click();
  await expect(ligne.getByText("Désactivé")).toBeVisible();

  await autre.goto("/comptabilite");
  await attendreUrl(autre, "/connexion");
  await ctx.close();
});

test("l'admin ne peut pas se désactiver lui-même (pas d'option)", async ({ page }) => {
  await seConnecter(page, COMPTES.admin.email);
  await attendreUrl(page, "/espace");
  await page.goto("/administration/utilisateurs?q=admin.e2e");
  const ligne = page.getByRole("listitem").filter({ hasText: COMPTES.admin.email });
  await ligne.getByRole("button", { name: /^Actions/ }).click();
  await expect(page.getByRole("menuitem", { name: "Désactiver" })).toHaveCount(0);
});

test("journal d'audit : la connexion de l'admin y figure", async ({ page }) => {
  await seConnecter(page, COMPTES.admin.email);
  await attendreUrl(page, "/espace");
  await page.goto("/administration/journal?q=connexion");
  // Libellé lisible, et non le code technique
  await expect(page.getByText("Connexion", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("auth.connexion")).toHaveCount(0);
});
