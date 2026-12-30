import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { COMPTES } from "./comptes";
import { attendreHydratation, attendreUrl, seConnecter } from "./helpers";

test("admin : aperçu puis import de la sauvegarde du prototype, sauvegardes listées", async ({ page }) => {
  // Nom d'événement unique : la base de test n'est pas vidée entre deux lancements.
  const nom = `Hira import E2E ${Date.now()}`;
  const donnees = JSON.parse(readFileSync("tests/fixtures/prototype-exemple.json", "utf8"));
  donnees.events[0].name = nom;

  await seConnecter(page, COMPTES.admin.email);
  await attendreUrl(page, "/espace");
  await page.goto("/administration/import");
  await expect(page.getByRole("heading", { name: "Sauvegardes", exact: true })).toBeVisible();
  // Téléchargement de toute la base : un fichier SQL compressé
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Télécharger la base de données" }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^base_eglise_\d{4}-\d{2}-\d{2}\.sql\.gz$/);

  await attendreHydratation(page, 'input[type="file"]');
  await page.getByLabel("Choisir le fichier").setInputFiles({
    name: "sauvegarde-prototype.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(donnees)),
  });
  await expect(page.getByText(/Aperçu : voici ce qui sera importé/)).toBeVisible();
  await expect(page.getByText("Nom manquant : personne ignorée.")).toBeVisible();
  await expect(page.getByText(/1 numéro absent ajouté comme disponibles/)).toBeVisible();

  // Rien n'est écrit avant la confirmation
  expect(await (await page.request.get("/billetterie/evenements")).text()).not.toContain(nom);

  await page.getByRole("button", { name: "Importer" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Importer" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Import terminé." })).toBeVisible();

  // L'événement importé : 7 billets, paiements déjà versés en caisse
  await page.goto("/billetterie/evenements");
  await page.getByRole("link", { name: new RegExp(nom) }).click();
  await expect(page.getByRole("heading", { level: 1, name: nom })).toBeVisible();
  await expect(page.getByText(/Importé de l'ancienne application · 3 billets/)).toBeVisible();

  // Un fichier qui n'est pas du JSON est refusé proprement
  await page.goto("/administration/import");
  await attendreHydratation(page, 'input[type="file"]');
  await page.getByLabel("Choisir le fichier").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("pas du json") });
  await expect(page.getByRole("alert").filter({ hasText: "Ce fichier n'est pas un JSON valide." })).toBeVisible();
});

test("trésorier : pas d'accès à l'import (page et API)", async ({ page }) => {
  await seConnecter(page, COMPTES.tresorier.email);
  await attendreUrl(page, "/espace");
  await page.goto("/administration/import");
  await expect(page.getByRole("button", { name: "Choisir le fichier" })).toHaveCount(0);
  const r = await page.request.post("/api/administration/import?etape=executer", { data: "{}" });
  expect(r.status()).toBe(403);
  const s = await page.request.get("/api/administration/sauvegardes/x.sql.gz");
  expect(s.status()).toBe(403);
  expect((await page.request.get("/api/administration/base")).status()).toBe(403);
});
