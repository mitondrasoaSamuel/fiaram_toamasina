import { expect, test } from "@playwright/test";
import { COMPTES } from "./comptes";
import { attendreHydratation, attendreUrl, seConnecter } from "./helpers";

test("une page privée renvoie vers la connexion", async ({ page }) => {
  await page.goto("/comptabilite");
  await attendreUrl(page, "/connexion");
});

test("connexion : plus de lien « mot de passe oublié », l'ancienne page renvoie vers la connexion", async ({ page }) => {
  await page.goto("/connexion");
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
  await expect(page.getByRole("link", { name: /oublié/i })).toHaveCount(0);
  await page.goto("/mot-de-passe-oublie");
  await attendreUrl(page, "/connexion");
});

test("mauvais mot de passe : message d'erreur, pas de session", async ({ page }) => {
  await seConnecter(page, COMPTES.admin.email, "mauvais-mot-de-passe-1");
  await expect(page.getByRole("alert").filter({ hasText: "Identifiant ou mot de passe incorrect." })).toBeVisible();
  await attendreUrl(page, "/connexion");
});

test("admin : choix de l'espace, tableau de bord, Ctrl+K, déconnexion", async ({ page }) => {
  await seConnecter(page, COMPTES.admin.email);
  await attendreUrl(page, "/espace");
  await expect(page.getByRole("heading", { name: "Choisissez votre espace" })).toBeVisible();

  await page.getByRole("link", { name: /Gestion comptable/ }).click();
  await attendreUrl(page, "/comptabilite");
  await expect(page.getByRole("heading", { level: 1, name: "Comptabilité" })).toBeVisible();
  await expect(page.getByText("Solde de la caisse")).toBeVisible();

  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Pages, actions…").fill("param");
  await page.getByRole("option", { name: "Paramètres de l'église" }).click();
  await attendreUrl(page, "/administration/parametres");

  await page.getByRole("button", { name: "Mon profil" }).click();
  await page.getByRole("menuitem", { name: "Se déconnecter" }).click();
  await attendreUrl(page, "/connexion");
  await page.goto("/espace");
  await attendreUrl(page, "/connexion");
});

test("connexion par téléphone (lecture seule) : deux espaces, pas d'administration", async ({ page }) => {
  await seConnecter(page, "034 00 000 01");
  await attendreUrl(page, "/espace");
  await page.getByRole("link", { name: /Gestion billetterie/ }).click();
  await attendreUrl(page, "/billetterie");
  await expect(page.getByRole("link", { name: "Paramètres de l'église" })).toHaveCount(0);

  await page.goto("/administration/parametres");
  await attendreUrl(page, "/acces-refuse");
  await expect(page.getByRole("heading", { name: "Accès refusé" })).toBeVisible();
});

test("responsable billetterie : va directement à son seul espace, comptabilité refusée", async ({ page }) => {
  await seConnecter(page, COMPTES.billetterie.email);
  await attendreUrl(page, "/billetterie");
  await page.goto("/comptabilite");
  await attendreUrl(page, "/acces-refuse");
});

test("bascule en malgache", async ({ page }) => {
  await seConnecter(page, COMPTES.admin.email);
  await attendreUrl(page, "/espace");
  await page.getByRole("button", { name: "mg" }).click();
  await expect(page.getByRole("heading", { name: "Safidio ny toerana hiasanao" })).toBeVisible();
  await page.getByRole("button", { name: "fr" }).click();
  await expect(page.getByRole("heading", { name: "Choisissez votre espace" })).toBeVisible();
});

test("photo de profil : ajout, affichée dans l'en-tête, puis retrait", async ({ page }) => {
  // Image PNG 2×2 valide (le navigateur la redimensionne avant l'envoi)
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==",
    "base64",
  );
  await seConnecter(page, COMPTES.tresorier.email);
  await attendreUrl(page, "/espace");
  await page.goto("/profil");
  await attendreHydratation(page, 'input[type="file"]');
  await page.getByLabel("Photo de profil").setInputFiles({ name: "moi.png", mimeType: "image/png", buffer: png });
  await expect(page.getByText("Photo de profil enregistrée")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mon profil" }).locator("img")).toHaveAttribute("src", /\/api\/fichiers\/utilisateurs\/.+\?v=\d+/);

  await page.getByRole("button", { name: "Retirer" }).click();
  await expect(page.getByText("Photo de profil retirée")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mon profil" }).locator("img")).toHaveCount(0);
});
