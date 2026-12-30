import { expect, test } from "@playwright/test";
import { COMPTES } from "./comptes";
import { attendreUrl, seConnecter } from "./helpers";

/**
 * Aucune erreur dans la console du navigateur en naviguant dans l'application
 * (build de production) : erreurs React, messages manquants, exceptions.
 */
test("navigation sans erreur dans la console", async ({ page }) => {
  test.setTimeout(120_000);
  const erreurs: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" || /use\(\)|MISSING_MESSAGE/.test(m.text())) erreurs.push(`${page.url()} : ${m.text()}`);
  });
  page.on("pageerror", (e) => erreurs.push(`${page.url()} : ${e.message}`));

  await seConnecter(page, COMPTES.admin.email);
  await attendreUrl(page, "/espace");
  for (const p of [
    "/comptabilite",
    "/comptabilite/caisse?periode=tout",
    "/comptabilite/antony",
    "/billetterie",
    "/billetterie/evenements",
    "/billetterie/billets",
    "/personnes",
    "/administration/utilisateurs",
    "/administration/journal",
    "/administration/import",
    "/profil",
  ]) {
    await page.goto(p);
    await page.waitForLoadState("networkidle");
  }
  // Navigation côté client (liens), comme un utilisateur
  await page.goto("/billetterie/billets");
  const lien = page.locator('a[href^="/billetterie/billets/"]').first();
  if (await lien.count()) {
    await lien.click();
    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: "Tous les événements" }).click();
    await page.waitForLoadState("networkidle");
  }
  expect(erreurs).toEqual([]);
});

test("favicon et robots.txt", async ({ request }) => {
  const icone = await request.get("/favicon.ico");
  expect(icone.status()).toBe(200);
  expect(icone.headers()["content-type"]).toMatch(/^image\//);
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toMatch(/User-Agent: \*\s+Disallow: \//i);
});
