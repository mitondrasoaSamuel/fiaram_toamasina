import { expect, test, type Page } from "@playwright/test";
import { COMPTES } from "./comptes";
import { attendreUrl, seConnecter } from "./helpers";

async function ouvrirFormulaire(page: Page) {
  await page.getByRole("button", { name: "Nouvelle opération" }).click();
  return page.getByRole("dialog");
}

async function signer(page: Page) {
  const zone = page.getByRole("img", { name: "Signez dans le cadre" });
  const b = (await zone.boundingBox())!;
  await page.mouse.move(b.x + 20, b.y + b.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(b.x + 20 + i * 25, b.y + b.height / 2 + (i % 2 ? -15 : 15));
  await page.mouse.up();
}

test("trésorier : entrée avec nouvel antony, sortie signée, refus si solde insuffisant, annulation, exports", async ({ page }) => {
  const antony = `Rakitra E2E ${Date.now()}`;
  await seConnecter(page, COMPTES.tresorier.email);
  await attendreUrl(page, "/espace");
  await page.goto("/comptabilite/caisse?periode=tout");

  // Entrée de 50 000 Ar avec un antony créé en l'écrivant
  let d = await ouvrirFormulaire(page);
  await d.getByLabel("Montant (Ar)").fill("50 000");
  await d.getByRole("combobox", { name: "Antony" }).click();
  await page.getByPlaceholder("Rechercher ou créer un antony…").fill(antony);
  await page.getByRole("option", { name: `Créer « ${antony} »` }).click();
  await d.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText(/Opération n° \d+ enregistrée/)).toBeVisible();
  const ligneE = page.getByRole("row").filter({ hasText: antony });
  await expect(ligneE).toContainText("50 000");

  // Double-clic sur la ligne : le détail s'ouvre dans une fenêtre
  await ligneE.dblclick();
  const detail = page.getByRole("dialog", { name: /^Opération n° \d+$/ });
  await expect(detail).toContainText(antony);
  await expect(detail).toContainText("Encaissement");
  await expect(detail).toContainText(/Saisie par/);
  await page.keyboard.press("Escape");
  await expect(detail).toBeHidden();

  // Sortie impossible : montant énorme
  d = await ouvrirFormulaire(page);
  await d.getByRole("radio", { name: /Décaissement/ }).click();
  await d.getByLabel("Montant (Ar)").fill("900 000 000");
  await d.getByRole("combobox", { name: "Antony" }).click();
  await page.getByPlaceholder("Rechercher ou créer un antony…").fill(antony);
  await page.getByRole("option", { name: antony, exact: true }).click();
  // Fanamarinana : note et signature facultatives
  await d.getByLabel("Note").fill("Facture JIRAMA");
  await d.getByLabel("Nom du signataire").fill("Rabe Mpitahiry");
  await signer(page);
  await d.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText(/Solde insuffisant/).first()).toBeVisible();

  // Sortie de 20 000 Ar : acceptée
  // Le montant se formate pendant la frappe
  await d.getByLabel("Montant (Ar)").fill("20000");
  await expect(d.getByLabel("Montant (Ar)")).toHaveValue("20 000");
  await d.getByRole("button", { name: "Enregistrer" }).click();
  await expect(d).toBeHidden();
  const ligneD = page.getByRole("row").filter({ hasText: antony }).filter({ hasText: "Rabe Mpitahiry" });
  await expect(ligneD.getByRole("img", { name: "Signature : Rabe Mpitahiry" })).toBeVisible();

  // Annulation de la sortie : la ligne reste, barrée, avec le motif
  await ligneD.getByRole("button", { name: /^Annuler n°/ }).click();
  await page.getByLabel("Motif de l'annulation").fill("Erreur de saisie");
  await page.getByRole("button", { name: "Annuler l'opération" }).click();
  await expect(page.getByText("Opération annulée")).toBeVisible();
  // Masquée par défaut, visible avec le filtre « Avec les annulées »
  await expect(ligneD).toHaveCount(0);
  await page.goto("/comptabilite/caisse?periode=tout&annulees=afficher");
  await expect(ligneD).toContainText(/Annulée le .*: Erreur de saisie/);
  await page.goto("/comptabilite/caisse?periode=tout&annulees=seules");
  await expect(ligneD).toBeVisible();
  // Seule la sortie annulée apparaît (l'entrée de 50 000 Ar n'est pas annulée)
  await expect(page.getByRole("row").filter({ hasText: antony })).toHaveCount(1);

  // Exports : registre « Bokim-bola », par année, en PDF puis Excel
  for (const [format, ext] of [["PDF", ".pdf"], ["Excel (.xlsx)", ".xlsx"]] as const) {
    await page.getByRole("button", { name: "Exporter" }).click();
    const d2 = page.getByRole("dialog");
    await d2.getByRole("radio", { name: "Une année" }).click();
    await d2.getByRole("radio", { name: format }).click();
    const [dl] = await Promise.all([page.waitForEvent("download"), d2.getByRole("link", { name: "Télécharger" }).click()]);
    expect(dl.suggestedFilename()).toMatch(new RegExp(`^bokim-bola_\\d{4}-01-01_\\d{4}-12-31\\${ext}$`));
  }
});

test("lecture seule : consulte et exporte, ne saisit pas", async ({ page, request }) => {
  await seConnecter(page, "034 00 000 01");
  await attendreUrl(page, "/espace");
  await page.goto("/comptabilite/caisse");
  await expect(page.getByRole("heading", { name: "Caisse" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Nouvelle opération" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Exporter" })).toBeVisible();
  // Sans session : renvoyé vers la connexion, aucun fichier servi
  const r = await request.get("/api/comptabilite/export?format=xlsx", { maxRedirects: 0 });
  expect([302, 303, 307, 403]).toContain(r.status());
  expect(r.headers()["content-type"] ?? "").not.toContain("spreadsheet");
});

test("responsable billetterie connecté : export et signatures de la caisse refusés", async ({ page }) => {
  await seConnecter(page, COMPTES.billetterie.email);
  await attendreUrl(page, "/billetterie");
  expect((await page.request.get("/api/comptabilite/export?format=pdf")).status()).toBe(403);
  expect((await page.request.get("/api/fichiers/signatures/inconnu")).status()).toBe(403);
});
