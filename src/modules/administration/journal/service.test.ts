import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { creerUtilisateur, testDb, viderBase } from "../../../../tests/setup/db";
import { creerJournalService } from "./service";

const svc = creerJournalService(testDb);

beforeEach(viderBase);
afterAll(() => testDb.$disconnect());

describe("journal d'audit", () => {
  it("filtre par élément, utilisateur, action et jour (heure de Madagascar)", async () => {
    const u = await creerUtilisateur({ email: "a@exemple.mg" });
    await testDb.journalAudit.createMany({
      data: [
        // 27/12 à 23 h 30 à Madagascar = 20 h 30 UTC
        { at: new Date("2026-12-27T20:30:00Z"), utilisateurId: u.id, action: "auth.connexion", entite: "Utilisateur" },
        // 28/12 à 0 h 30 à Madagascar = 27/12 21 h 30 UTC
        { at: new Date("2026-12-27T21:30:00Z"), utilisateurId: null, action: "personnes.creer", entite: "Personne" },
      ],
    });
    expect((await svc.lister({ du: "2026-12-27", au: "2026-12-27" })).items.map((j) => j.action)).toEqual(["auth.connexion"]);
    expect((await svc.lister({ du: "2026-12-28" })).items.map((j) => j.action)).toEqual(["personnes.creer"]);
    expect((await svc.lister({ entite: "Personne" })).total).toBe(1);
    expect((await svc.lister({ utilisateurId: u.id })).total).toBe(1);
    expect((await svc.lister({ action: "connexion" })).total).toBe(1);
    const f = await svc.filtres();
    expect(f.entites).toEqual(["Personne", "Utilisateur"]);
  });

  it("du plus récent au plus ancien", async () => {
    await testDb.journalAudit.createMany({
      data: [
        { action: "a", entite: "X" },
        { action: "b", entite: "X" },
      ],
    });
    expect((await svc.lister({})).items.map((j) => j.action)).toEqual(["b", "a"]);
  });
});
