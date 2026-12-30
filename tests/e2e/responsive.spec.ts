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
