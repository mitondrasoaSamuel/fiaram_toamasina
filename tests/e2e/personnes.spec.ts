import { expect, test } from "@playwright/test";
import { COMPTES } from "./comptes";
import { attendreUrl, seConnecter } from "./helpers";

test("créer, rechercher, modifier, archiver puis restaurer une personne", async ({ page }) => {
  const nom = `Rakotobe E2E ${Date.now()}`;
  await seConnecter(page, COMPTES.billetterie.email);
  await attendreUrl(page, "/billetterie");
  await page.goto("/personnes");

  await page.getByRole("button", { name: "Nouvelle personne" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nom").fill(nom);
  await dialog.getByLabel("Téléphone").fill("034 55 666 77");
  await dialog.getByLabel("Fivorimbavaka").fill("Ambohijatovo");
  await dialog.getByRole("radio", { name: "Eny" }).click();
  await dialog.getByRole("radio", { name: "Tanora" }).click();
  await dialog.getByRole("button", { name: "Créer" }).click();

  // Retour à la liste
  await expect(page).toHaveURL(/\/personnes$/);
  await expect(page.getByRole("link", { name: new RegExp(nom) })).toBeVisible();
  await expect(page.getByText("034 55 666 77")).toBeVisible();
  await expect(page.getByText("Tanora", { exact: true })).toBeVisible();

  // Recherche par chiffres du téléphone
  await page.goto("/personnes");
  await page.getByLabel("Nom, téléphone, fivorimbavaka…").fill("0345566677");
  await expect(page).toHaveURL(/q=0345566677/); // la recherche est appliquée (délai de frappe)
  await expect(page.getByRole("link", { name: new RegExp(nom) })).toBeVisible();

  // Modification
  await page.getByRole("link", { name: new RegExp(nom) }).click();
  await page.getByRole("button", { name: "Modifier" }).click();
  await page.getByRole("dialog").getByLabel("Andraikitra").fill("Mpitan-tsoratra");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Mpitan-tsoratra")).toBeVisible();

  // Archivage avec confirmation
  await page.getByRole("button", { name: "Archiver" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Archiver" }).click();
  await expect(page.getByText(/^Archivée le/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Modifier" })).toHaveCount(0);

  await page.goto(`/personnes?q=${encodeURIComponent(nom)}`);
  await expect(page.getByText("Aucune personne ne correspond à la recherche.")).toBeVisible();

  await page.goto(`/personnes?q=${encodeURIComponent(nom)}&statut=archivees`);
  await page.getByRole("link", { name: new RegExp(nom) }).click();
  await page.getByRole("button", { name: "Restaurer" }).click();
  await expect(page.getByRole("button", { name: "Modifier" })).toBeVisible();
});

test("lecture seule : liste visible, ni création ni gestion des sampana", async ({ page }) => {
  await seConnecter(page, "034 00 000 01");
  await attendreUrl(page, "/espace");
  await page.goto("/personnes");
  await expect(page.getByRole("heading", { name: "Personnes" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Nouvelle personne" })).toHaveCount(0);
  await page.goto("/personnes/sampana");
  await attendreUrl(page, "/acces-refuse");
});
