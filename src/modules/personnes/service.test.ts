import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { creerUtilisateur, testDb, viderBase } from "../../../tests/setup/db";
import { personneSchema } from "./schemas";
import { creerPersonnesService } from "./service";

const svc = creerPersonnesService(testDb);
const PNG_1PX =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

let auteur: string;
beforeEach(async () => {
  await viderBase();
  auteur = (await creerUtilisateur({ email: "tresorier@exemple.mg" })).id;
});
afterAll(() => testDb.$disconnect());

const saisie = (v: Record<string, unknown> = {}) =>
  personneSchema.parse({ nom: "Rakoto Jean", olomBoahosotra: false, sampanaIds: [], ...v });

describe("validation", () => {
  it("normalise le téléphone et vide les champs blancs", () => {
    const d = saisie({ telephone: "034 12 345 67", fivorimbavaka: "  ", autresInfos: "" });
    expect(d.telephone).toBe("+261341234567");
    expect(d.fivorimbavaka).toBeNull();
    expect(d.autresInfos).toBeNull();
  });

  it("refuse un nom trop court et un téléphone illisible", () => {
    expect(personneSchema.safeParse({ nom: "R", olomBoahosotra: false, sampanaIds: [] }).success).toBe(false);
    const r = personneSchema.safeParse({ nom: "Rabe", telephone: "12", olomBoahosotra: false, sampanaIds: [] });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe("telephoneInvalide");
    expect(personneSchema.safeParse({ nom: "Rabe", olomBoahosotra: false, sampanaIds: [1, 2] }).success).toBe(false);
  });
});

describe("création et modification", () => {
  it("crée une personne avec sampana et photo, journalisée sans la photo", async () => {
    const p = await svc.creer(saisie({ sampanaIds: [1], photo: PNG_1PX, olomBoahosotra: true }), auteur);
    expect(p.sampana.map((s) => s.sampana.libelle)).toEqual(["Tanora"]);
    expect(p.photoMime).toBe("image/png");
    const j = await testDb.journalAudit.findFirstOrThrow({ where: { action: "personnes.creer" } });
    expect(j.utilisateurId).toBe(auteur);
    expect(JSON.stringify(j.apres)).not.toContain("iVBOR");
  });

  it("refuse une fausse image", async () => {
    const faux = `data:image/png;base64,${Buffer.from("pas une image").toString("base64")}`;
    await expect(svc.creer(saisie({ photo: faux }), auteur)).rejects.toMatchObject({ code: "formatImage" });
    expect(await testDb.personne.count()).toBe(0);
  });

  it("refuse un sampana désactivé ou inconnu", async () => {
    await svc.basculerSampana(2, false, auteur);
    await expect(svc.creer(saisie({ sampanaIds: [2] }), auteur)).rejects.toMatchObject({ code: "sampanaInvalide" });
    await expect(svc.creer(saisie({ sampanaIds: [999] }), auteur)).rejects.toMatchObject({ code: "sampanaInvalide" });
  });

  it("modifie : remplace les sampana, garde la photo si non envoyée, journalise avant/après", async () => {
    const p = await svc.creer(saisie({ sampanaIds: [1], photo: PNG_1PX }), auteur);
    const m = await svc.modifier({ ...saisie({ nom: "Rakoto Paul", sampanaIds: [2] }), id: p.id }, auteur);
    expect(m.nom).toBe("Rakoto Paul");
    expect(m.sampana.map((s) => s.sampana.id)).toEqual([2]);
    expect(m.photoMime).toBe("image/png");
    const j = await testDb.journalAudit.findFirstOrThrow({ where: { action: "personnes.modifier" } });
    expect(j.avant).toMatchObject({ nom: "Rakoto Jean", sampana: ["Tanora"] });
    expect(j.apres).toMatchObject({ nom: "Rakoto Paul", sampana: ["Dorkasy"] });

    const sansPhoto = await svc.modifier({ ...saisie({ photo: "" }), id: p.id }, auteur);
    expect(sansPhoto.photoMime).toBeNull();
  });
});

describe("recherche", () => {
  beforeEach(async () => {
    await svc.creer(saisie({ nom: "Rasoanirina Hélène", telephone: "0341234567", fivorimbavaka: "Ambohijatovo", sampanaIds: [2] }), auteur);
    await svc.creer(saisie({ nom: "Rakotomalala Jean", telephone: "0329876543", andraikitra: "Diakona", sampanaIds: [1] }), auteur);
    await svc.creer(saisie({ nom: "Randria Paul" }), auteur);
  });

  it("par nom, sans tenir compte de la casse ni des accents", async () => {
    const r = await svc.lister({ q: "helene" });
    expect(r.items.map((p) => p.nom)).toEqual(["Rasoanirina Hélène"]);
  });

  it("par téléphone saisi au format local", async () => {
    expect((await svc.lister({ q: "032 98" })).items.map((p) => p.nom)).toEqual(["Rakotomalala Jean"]);
  });

  it("par fivorimbavaka, andraikitra et sampana", async () => {
    expect((await svc.lister({ q: "ambohijatovo" })).total).toBe(1);
    expect((await svc.lister({ q: "diakona" })).total).toBe(1);
    expect((await svc.lister({ sampanaId: 1 })).items.map((p) => p.nom)).toEqual(["Rakotomalala Jean"]);
  });

  it("archiver retire de la liste active et de la recherche rapide ; restaurer la remet", async () => {
    const paul = (await svc.lister({ q: "Paul" })).items[0]!;
    await svc.archiver(paul.id, auteur);
    expect((await svc.lister({})).total).toBe(2);
    expect((await svc.lister({ archivees: true })).items.map((p) => p.nom)).toEqual(["Randria Paul"]);
    expect(await svc.rechercherRapide("Paul")).toEqual([]);
    await expect(svc.archiver(paul.id, auteur)).rejects.toMatchObject({ code: "introuvable" });
    await expect(svc.modifier({ ...saisie(), id: paul.id }, auteur)).rejects.toMatchObject({ code: "personneArchivee" });
    await svc.restaurer(paul.id, auteur);
    expect((await svc.rechercherRapide("paul")).map((p) => p.nom)).toEqual(["Randria Paul"]);
  });

  it("pagine par 25", async () => {
    for (let i = 0; i < 30; i++) await testDb.personne.create({ data: { nom: `Zafy ${String(i).padStart(2, "0")}` } });
    const p2 = await svc.lister({ q: "Zafy", page: 2 });
    expect(p2).toMatchObject({ total: 30, pages: 2, page: 2 });
    expect(p2.items).toHaveLength(5);
  });
});

describe("création rapide", () => {
  it("crée avec nom et téléphone seulement", async () => {
    const p = await svc.creerRapide({ nom: "Vahiny", telephone: null }, auteur);
    expect(p.nom).toBe("Vahiny");
    expect(await testDb.journalAudit.count({ where: { action: "personnes.creer", entiteId: p.id } })).toBe(1);
  });
});

describe("sampana", () => {
  it("ajout, renommage, unicité insensible à la casse", async () => {
    const s = await svc.creerSampana("Mpiandry", auteur);
    await expect(svc.creerSampana("MPIANDRY", auteur)).rejects.toMatchObject({ code: "sampanaExiste" });
    await expect(svc.renommerSampana(s.id, "tanora", auteur)).rejects.toMatchObject({ code: "sampanaExiste" });
    await svc.renommerSampana(s.id, "Mpiandry Tanora", auteur);
    const liste = await svc.listerSampana();
    expect(liste.map((x) => x.libelle)).toContain("Mpiandry Tanora");
  });

  it("désactivé : reste sur les fiches existantes", async () => {
    const p = await svc.creer(saisie({ sampanaIds: [3] }), auteur);
    await svc.basculerSampana(3, false, auteur);
    const fiche = await svc.obtenir(p.id);
    expect(fiche?.sampana.map((s) => s.sampana.libelle)).toEqual(["FDL"]);
  });
});
