import { expect, test, type Page } from "@playwright/test";
import { COMPTES } from "./comptes";
import { attendreHydratation, attendreUrl, seConnecter } from "./helpers";

/** Remplace l'impression par une capture du HTML des tickets (pas de boîte système). */
async function intercepterImpression(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __tickets: string[] };
    w.__tickets = [];
    new MutationObserver((ms) => {
      for (const m of ms)
        for (const n of m.addedNodes)
          if (n instanceof HTMLIFrameElement)
            n.contentWindow!.print = () => w.__tickets.push(n.contentDocument!.body.innerText);
    }).observe(document.body, { childList: true });
  });
}
const toasts = (page: Page) => page.getByRole("region", { name: /Notifications/ });
const tickets = (page: Page) => page.evaluate(() => (window as unknown as { __tickets: string[] }).__tickets);

test("billetterie : événement, attribution, paiement, consommation avec ticket, duplicata, versement en caisse", async ({ page, browser }) => {
  const libelle = `Concert E2E ${Date.now()}`;
  const nom = `Razafy E2E ${Date.now()}`;

  await seConnecter(page, COMPTES.billetterie.email);
  await attendreUrl(page, "/billetterie");
  await page.goto("/billetterie/evenements");

  // Événement à deux types : numérotation continue
  await page.getByRole("button", { name: "Nouvel événement" }).click();
  let d = page.getByRole("dialog");
  await d.getByLabel("Libellé").fill(libelle);
  await d.getByLabel("Date").fill("2027-01-15");
  await d.getByLabel("Nom du type (facultatif)").fill("Standard");
  await d.getByLabel("Prix (Ar)").fill("5 000");
  await d.getByLabel("Quantité").fill("5");
  await d.getByRole("button", { name: "Ajouter un type" }).click();
  await d.getByLabel("Nom du type (facultatif)").nth(1).fill("VIP");
  await d.getByLabel("Prix (Ar)").nth(1).fill("20000");
  await d.getByLabel("Quantité").nth(1).fill("2");
  await expect(d.getByText("n° 6 à 7").first()).toBeVisible();
  await d.getByRole("button", { name: "Créer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: libelle })).toBeVisible();
  const urlEvenement = page.url();

  // Attribution de 2 billets Standard, non payés, à une personne créée à la volée
  await page.getByRole("link", { name: "Voir les billets" }).click();
  // On reste dans « Événements », avec un retour vers la fiche
  await expect(page).toHaveURL(/\/billetterie\/evenements\/[^/]+\/billets$/);
  await expect(page.getByRole("link", { name: libelle })).toHaveAttribute("href", new URL(urlEvenement).pathname);
  // Le menu « Billets » liste les événements : un clic ouvre leurs billets
  await page.goto("/billetterie/billets");
  await page.getByRole("link", { name: new RegExp(libelle) }).click();
  await expect(page.getByRole("link", { name: "Tous les événements" })).toBeVisible();
  await page.getByRole("button", { name: "Attribuer des billets" }).click();
  d = page.getByRole("dialog");
  await d.getByRole("combobox", { name: "Personne" }).click();
  await page.getByPlaceholder("Rechercher une personne…").fill(nom);
  await page.getByRole("option", { name: `Créer « ${nom} »` }).click();
  await expect(d.getByRole("combobox", { name: "Personne" })).toHaveText(nom);
  await d.getByLabel("Nombre de billets").fill("2");
  await d.getByRole("button", { name: "Attribuer des billets" }).click();
  await expect(page.getByText("Billets n° 1, 2 attribués")).toBeVisible();

  // Recherche par numéro exact
  await page.getByPlaceholder("N° exact, nom ou téléphone…").fill("2");
  await expect(page.getByRole("listitem").filter({ hasText: nom })).toHaveCount(1);

  // Gestion : un billet non payé ne se consomme pas, on encaisse le n° 1
  await intercepterImpression(page);
  await page.getByRole("button", { name: "Gérer" }).click();
  d = page.getByRole("dialog", { name: `Billets de ${nom}` });
  await expect(d.getByText("Réservés, non payés")).toBeVisible();
  // Non payé : seulement « consommer sans paiement », jamais la consommation normale
  await expect(d.getByRole("button", { name: /^Consommer \d/ })).toHaveCount(0);
  await expect(d.getByRole("button", { name: "Consommer sans paiement" })).toBeVisible();
  await d.getByRole("checkbox", { name: "n° 2" }).click();
  await d.getByRole("button", { name: /Encaisser · 5\s000\sAr/ }).click();
  await expect(toasts(page).getByText(/Billet payé : 5\s000\sAr/)).toBeVisible();

  // La fenêtre se ferme après l'encaissement
  await expect(d).toHaveCount(0);
  await page.getByRole("button", { name: "Gérer" }).click();

  // Consommation définitive avec confirmation, puis ticket imprimé
  await d.getByRole("button", { name: "Consommer 1 billet" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("n° 1");
  await page.getByRole("alertdialog").getByRole("button", { name: "Consommer 1 billet" }).click();
  await expect(toasts(page).getByText("Billet consommé")).toBeVisible();
  await expect.poll(async () => (await tickets(page)).length).toBe(1);
  const [original] = await tickets(page);
  expect(original).toContain(libelle);
  expect(original).toContain(nom);
  expect(original).not.toContain("DUPLICATA");
  // Le nom de l'église est seulement en bas du ticket
  expect(original!.indexOf(libelle)).toBeLessThan(original!.indexOf("Fiaram"));

  // La fenêtre se ferme après la consommation ; les consommés sont repliés
  await expect(d).toHaveCount(0);
  await page.getByRole("button", { name: "Gérer" }).click();
  await expect(d.getByRole("button", { name: "Réimprimer n° 1" })).toBeHidden();
  await d.getByRole("button", { name: "Consommés (1)" }).click();

  // Réimpression : marquée DUPLICATA
  await d.getByRole("button", { name: "Réimprimer n° 1" }).click();
  await expect.poll(async () => (await tickets(page)).length).toBe(2);
  expect((await tickets(page))[1]).toContain("DUPLICATA");

  // Le n° 2 (non payé) peut être retiré : il redevient disponible
  await d.getByRole("button", { name: "Retirer" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Retirer" }).click();
  await expect(toasts(page).getByText("Billet remis en vente")).toBeVisible();
  await page.keyboard.press("Escape");

  // Le responsable billetterie ne verse pas en caisse
  await page.goto(urlEvenement);
  await expect(page.getByRole("button", { name: "Verser en caisse" })).toHaveCount(0);

  // Le trésorier verse une fois ; la seconde fois il n'y a plus rien à verser
  const ctx = await browser.newContext();
  const p2 = await ctx.newPage();
  await seConnecter(p2, COMPTES.tresorier.email);
  await attendreUrl(p2, "/espace");
  await p2.goto(urlEvenement);
  await p2.getByRole("button", { name: "Verser en caisse" }).click();
  const versement = p2.getByRole("dialog");
  await versement.getByLabel("Nom de la personne qui verse").fill("Rabe");
  const toileVersement = versement.locator("canvas");
  await toileVersement.scrollIntoViewIfNeeded();
  const boxVersement = await toileVersement.boundingBox();
  if (!boxVersement) throw new Error("signature");
  await p2.mouse.move(boxVersement.x + 20, boxVersement.y + 20);
  await p2.mouse.down();
  await p2.mouse.move(boxVersement.x + 80, boxVersement.y + 40);
  await p2.mouse.up();
  await versement.getByRole("button", { name: "Verser en caisse" }).click();
  await expect(p2.getByText(/Versé en caisse : opération n° \d+/)).toBeVisible();
  await expect(p2.getByRole("button", { name: "Tout est versé" })).toBeDisabled();
  await p2.goto("/comptabilite/caisse?periode=tout");
  const ligne = p2.getByRole("row").filter({ hasText: `Billetterie : ${libelle}` });
  await expect(ligne).toContainText("5 000");
  await expect(ligne.getByRole("button")).toHaveCount(0);
  await ctx.close();

  // Clôture : l'événement passe dans les archives (Événements et Billets)
  const idEvenement = new URL(urlEvenement).pathname.split("/").pop()!;
  await page.goto(`/billetterie/billets/${idEvenement}`);
  await page.getByRole("button", { name: "Clôturer" }).click();
  const cloture = page.getByRole("dialog");
  await cloture.getByLabel("Nom de la personne qui clôture").fill("Rabe");
  const toile = cloture.locator("canvas");
  await toile.scrollIntoViewIfNeeded();
  const box = await toile.boundingBox();
  if (!box) throw new Error("signature");
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 80, box.y + 40);
  await page.mouse.up();
  await cloture.getByRole("button", { name: "Clôturer" }).click();
  await expect(toasts(page).getByText(/Événement clôturé/)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Clôturé");
  await expect(page.getByText("Reçu")).toBeVisible();
  await expect(page.getByText("Détail par type")).toBeVisible();
  await expect(page.getByRole("button", { name: "Attribuer des billets" })).toHaveCount(0);
  // Les billets restent consultables
  await expect(page.getByRole("listitem").filter({ hasText: nom }).first()).toBeVisible();

  // Absent des listes « En cours », présent dans « Archivés » (et trouvable par la recherche)
  await page.goto(`/billetterie/billets?q=${encodeURIComponent(libelle)}`);
  await expect(page.getByRole("link", { name: new RegExp(libelle) })).toHaveCount(0);
  await page.goto(`/billetterie/billets?archives=1&q=${encodeURIComponent(libelle)}`);
  await expect(page.getByRole("link", { name: new RegExp(libelle) })).toBeVisible();
  await page.goto(`/billetterie/evenements?archives=1&q=${encodeURIComponent(libelle)}`);
  await expect(page.getByRole("link", { name: new RegExp(libelle) })).toBeVisible();

  // On peut le rouvrir
  await page.goto(`/billetterie/billets/${idEvenement}`);
  await page.getByRole("button", { name: "Rouvrir" }).click();
  await expect(toasts(page).getByText("Événement rouvert")).toBeVisible();
  await expect(page.getByRole("button", { name: "Attribuer des billets" })).toBeVisible();
});

test("lecture seule : voit les billets, n'attribue ni ne gère", async ({ page }) => {
  await seConnecter(page, COMPTES.lecture.telephone);
  await attendreUrl(page, "/espace");
  await page.goto("/billetterie/evenements");
  await expect(page.getByRole("button", { name: "Nouvel événement" })).toHaveCount(0);
  await page.goto("/billetterie/billets");
  await expect(page.getByRole("button", { name: "Attribuer des billets" })).toHaveCount(0);
});

test("responsable : tranche confiée, billet consommé avant paiement puis encaissé", async ({ page }) => {
  const libelle = `Tranches E2E ${Date.now()}`;
  const vendeur = `Vendeur E2E ${Date.now()}`;
  await seConnecter(page, COMPTES.billetterie.email);
  await attendreUrl(page, "/billetterie");
  await page.goto("/billetterie/evenements");
  await page.getByRole("button", { name: "Nouvel événement" }).click();
  let d = page.getByRole("dialog");
  await d.getByLabel("Libellé").fill(libelle);
  await d.getByLabel("Date").fill("2027-02-01");
  await d.getByLabel("Prix (Ar)").fill("5000");
  await d.getByLabel("Quantité").fill("20");
  await d.getByRole("button", { name: "Créer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: libelle })).toBeVisible();
  const idEvenement = new URL(page.url()).pathname.split("/").pop()!;

  // Menu « Responsables » : l'événement, puis une tranche 1 à 10 confiée à un vendeur (créé à la volée)
  await page.goto(`/billetterie/responsables?q=${encodeURIComponent(libelle)}`);
  await page.getByRole("link", { name: new RegExp(libelle) }).click();
  await attendreUrl(page, `/billetterie/responsables/${idEvenement}`);
  await page.getByRole("button", { name: "Confier des billets" }).click();
  d = page.getByRole("dialog");
  await d.getByRole("combobox", { name: "Responsable" }).click();
  await page.getByPlaceholder("Rechercher une personne…").fill(vendeur);
  await page.getByRole("option", { name: `Créer « ${vendeur} »` }).click();
  // Carte des numéros : on touche le 1 puis le 10
  await d.getByRole("button", { name: "1", exact: true }).click();
  await d.getByRole("button", { name: "10", exact: true }).click();
  await expect(d.getByLabel("Du n°")).toHaveValue("1");
  await expect(d.getByLabel("Au n°")).toHaveValue("10");
  await expect(d.getByText("10 billets seront confiés")).toBeVisible();
  await d.getByRole("button", { name: "Confier des billets" }).click();
  await expect(toasts(page).getByText(`10 billets confiés à ${vendeur}`)).toBeVisible();
  await page.getByRole("button", { name: "Confier des billets" }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "9", exact: true })).toBeDisabled();
  await page.keyboard.press("Escape");
  const ligne = page.getByRole("row").filter({ hasText: vendeur });
  await expect(ligne).toContainText("1–10");
  await expect(ligne).toContainText("0 / 10");

  // Le n° 3 entre sans avoir été payé (depuis la liste des billets)
  await page.goto(`/billetterie/billets/${idEvenement}`);
  await attendreHydratation(page, 'button[aria-label="Actions sur le billet n° 3"]');
  await intercepterImpression(page);
  await page.getByRole("button", { name: "Actions sur le billet n° 3" }).click();
  await page.getByRole("menuitem", { name: "Consommer sans paiement" }).click();
  await expect(page.getByRole("alertdialog")).toContainText(vendeur);
  await page.getByRole("alertdialog").getByRole("button", { name: "Consommer sans paiement" }).click();
  await expect.poll(async () => (await tickets(page)).length).toBe(1);
  expect((await tickets(page))[0]).toContain("NON PAYÉ");

  // Sur la liste : un lien discret ; le détail est dans « Responsables »
  await page.getByRole("link", { name: /1 billet consommé non payé/ }).click();
  await attendreUrl(page, `/billetterie/responsables/${idEvenement}`);
  const alerte = page.getByRole("region", { name: "Consommés mais pas encore payés" });
  await expect(alerte).toContainText(`À réclamer à ${vendeur}`);
  await expect(alerte).toContainText("5 000");
  await expect(ligne).toContainText("5 000");

  // Encaissé ensuite : l'alerte disparaît
  await alerte.getByRole("button", { name: "Actions sur le billet n° 3" }).click();
  await page.getByRole("menuitem", { name: /Encaisser 5\s000\sAr/ }).click();
  await expect(toasts(page).getByText(/Billet n° 3 encaissé/)).toBeVisible();
  await expect(alerte).toHaveCount(0);
});

test("responsable à court : un billet lui est ajouté, puis créé quand le stock est épuisé", async ({ page }) => {
  const libelle = `Stock E2E ${Date.now()}`;
  const vendeur = `Samuel E2E ${Date.now()}`;
  await seConnecter(page, COMPTES.billetterie.email);
  await attendreUrl(page, "/billetterie");
  await page.goto("/billetterie/evenements");
  await page.getByRole("button", { name: "Nouvel événement" }).click();
  let d = page.getByRole("dialog");
  await d.getByLabel("Libellé").fill(libelle);
  await d.getByLabel("Date").fill("2027-03-01");
  await d.getByLabel("Prix (Ar)").fill("10000");
  await d.getByLabel("Quantité").fill("2");
  await d.getByRole("button", { name: "Créer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: libelle })).toBeVisible();
  const id = new URL(page.url()).pathname.split("/").pop()!;

  await page.goto(`/billetterie/responsables/${id}`);
  await page.getByRole("button", { name: "Confier des billets" }).click();
  d = page.getByRole("dialog");
  await d.getByRole("combobox", { name: "Responsable" }).click();
  await page.getByPlaceholder("Rechercher une personne…").fill(vendeur);
  await page.getByRole("option", { name: `Créer « ${vendeur} »` }).click();
  await d.getByRole("button", { name: "1", exact: true }).click();
  await d.getByRole("button", { name: "1", exact: true }).click();
  await d.getByRole("button", { name: "Confier des billets" }).click();
  await expect(toasts(page).getByText(`1 billet confié à ${vendeur}`)).toBeVisible();

  await page.goto(`/billetterie/billets/${id}`);
  await page.getByRole("button", { name: "Attribuer des billets" }).click();
  d = page.getByRole("dialog");
  await d.getByRole("combobox", { name: "Prendre dans les billets de" }).click();
  await page.getByPlaceholder("Rechercher", { exact: true }).fill("samuel e2e");
  await page.getByRole("option", { name: new RegExp(vendeur) }).click();
  await d.getByRole("combobox", { name: "Personne" }).click();
  await page.getByPlaceholder("Rechercher une personne…").fill(`Acheteur ${vendeur}`);
  await page.getByRole("option", { name: `Créer « Acheteur ${vendeur} »` }).click();
  await d.getByLabel("Nombre de billets").fill("3");
  await expect(d.getByRole("status")).toContainText("1 billet libre lui sera confié");
  await expect(d.getByRole("status")).toContainText("un nouveau billet sera créé (n° 3)");
  await d.getByRole("button", { name: "Attribuer des billets" }).click();
  await expect(toasts(page).getByText("Billets n° 1, 2, 3 attribués")).toBeVisible();
  await expect(toasts(page).getByText("Nouveau billet créé : n° 3")).toBeVisible();

  // Filtre des responsables avec recherche
  await page.getByRole("combobox", { name: "Responsable" }).click();
  await page.getByPlaceholder("Rechercher", { exact: true }).fill(vendeur);
  await page.getByRole("option", { name: vendeur }).click();
  await expect(page).toHaveURL(/responsable=/);
  await expect(page.getByRole("listitem").filter({ hasText: vendeur })).toHaveCount(3);

  // Trois billets consommés d'un coup : un seul ticket, avec le nombre et le total
  await intercepterImpression(page);
  await page.getByRole("button", { name: "Gérer" }).first().click();
  d = page.getByRole("dialog");
  await d.getByRole("button", { name: "Consommer sans paiement" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Consommer sans paiement" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(async () => (await tickets(page)).length).toBe(1);
  const [ticket] = await tickets(page);
  expect(ticket).toContain("3 billets");
  expect(ticket).not.toMatch(/N°\s*1/);
  expect(ticket).toMatch(/NON PAYÉ · 30\s000\sAr/);
});
