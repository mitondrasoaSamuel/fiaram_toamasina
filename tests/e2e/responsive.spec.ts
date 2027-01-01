import { expect, test } from "@playwright/test";
import { COMPTES } from "./comptes";
import { attendreUrl, seConnecter } from "./helpers";

test("téléphone : menu dans un panneau latéral, pas de défilement horizontal", async ({ page }) => {
  await seConnecter(page, COMPTES.admin.email);
  await attendreUrl(page, "/espace");
  await page.getByRole("link", { name: /Gestion billetterie/ }).click();
  await attendreUrl(page, "/billetterie");

  const largeur = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(largeur).toBeLessThanOrEqual(0);

  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Personnes" }).click();
  await attendreUrl(page, "/personnes");
});

test.describe("petit téléphone (360 px)", () => {
  test.use({ viewport: { width: 360, height: 780 } });

  test("aucune page ne déborde en largeur", async ({ page }) => {
    test.setTimeout(90_000);
    await seConnecter(page, COMPTES.admin.email);
    await attendreUrl(page, "/espace");
    const pages = [
      "/comptabilite",
      "/comptabilite/caisse?periode=tout",
      "/comptabilite/antony",
      "/billetterie",
      "/billetterie/evenements",
      "/billetterie/billets",
      "/personnes",
      "/personnes/sampana",
      "/administration/utilisateurs",
      "/administration/parametres",
      "/administration/journal",
      "/administration/import",
      "/profil",
      "/espace",
    ];
    // Fiche du premier événement, s'il y en a un
    await page.goto("/billetterie/evenements");
    const lien = page.locator('a[href^="/billetterie/evenements/"]').first();
    if (await lien.count()) pages.push((await lien.getAttribute("href"))!);

    for (const p of pages) {
      await page.goto(p);
      await page.waitForLoadState("networkidle");
      const depassement = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(depassement, `${p} déborde de ${depassement} px`).toBeLessThanOrEqual(0);
    }
  });
});

test("téléphone : toucher la zone de signature ouvre une grande surface", async ({ page }) => {
  await seConnecter(page, COMPTES.tresorier.email);
  await attendreUrl(page, "/espace");
  await page.goto("/comptabilite/caisse?periode=tout");
  await page.getByRole("button", { name: "Nouvelle opération" }).click();
  const formulaire = page.getByRole("dialog", { name: "Nouvelle opération" });

  // L'erreur du montant disparaît dès qu'on écrit
  await formulaire.getByRole("button", { name: "Enregistrer" }).click();
  await expect(formulaire.getByText("Montant invalide").first()).toBeVisible();
  await formulaire.getByLabel("Montant (Ar)").fill("10000");
  await expect(formulaire.getByText("Montant invalide")).toHaveCount(0);

  await formulaire.getByRole("button", { name: "Toucher pour signer" }).click();
  const grande = page.getByRole("img", { name: "Grande zone de signature" });
  await page.waitForTimeout(300); // fin de l'animation d'ouverture
  const b = (await grande.boundingBox())!;
  expect(b.height).toBeGreaterThan(300);
  await page.mouse.move(b.x + 30, b.y + 60);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width - 30, b.y + b.height - 60, { steps: 12 });
  await page.mouse.up();
  await page.screenshot({ path: "test-results/signature-grande.png" });
  await page.getByRole("button", { name: "Valider la signature" }).click();
  await expect(formulaire.getByRole("img", { name: "Signature saisie" })).toBeVisible();
  await page.screenshot({ path: "test-results/signature-apercu.png" });
});
