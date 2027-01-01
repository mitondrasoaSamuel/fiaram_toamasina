import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { creerUtilisateur, testDb, viderBase } from "../../../../tests/setup/db";
import { creerBilletterieService } from "@/modules/billetterie/service";
import { creerComptaService } from "@/modules/comptabilite/service";
import { analyser, lireDate, resumer } from "./analyse";
import { creerImportService } from "./service";

const svc = creerImportService(testDb);
const compta = creerComptaService(testDb);
const billetterie = creerBilletterieService(testDb);
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const preuve = { nom: "Rabe", signature: PNG, remarque: null };

/** Sauvegarde type du prototype, avec quelques défauts volontaires. */
const sauvegarde = () => ({
  people: [
    { name: "Rakoto Jean", tel: "034 11 222 33", fiv: "Ambohijatovo", and: "Diakona", olo: true, info: "Trésorier adjoint", photo: PNG },
    { name: "Rasoa Marie", tel: "abc", olo: "oui" },
    { name: "" },
  ],
  motifs: ["Rakitra", "Jiro sy rano", "rakitra"],
  ops: [
    { date: "2026-01-05", type: "in", amt: 100000, why: "Rakitra", who: "Rakoto Jean" },
    { date: "10/01/2026", type: "out", amt: "30 000", why: "Jiro sy rano", who: "Rasoa Marie", sig: PNG },
    { date: "2026-01-03", type: "in", amt: 5000, why: "Fanatitra" },
    { date: "2026-01-12", type: "out", amt: 2000, why: "Taxi", cancel: "Doublon" },
    { date: "2026-02-30", type: "in", amt: 1000, why: "X" },
    { date: "2026-01-15", type: "transfert", amt: 1000, why: "X" },
    { date: "2026-01-15", type: "in", amt: -5, why: "X" },
    { date: "2026-01-16", type: "in", amt: 7000 },
  ],
  events: [
    {
      name: "Hira 2025",
      date: "2025-12-24",
      tickets: [
        { n: 1, price: 5000, name: "Rakoto Jean", tel: "0341122233", paid: true, used: true },
        { n: 2, price: 5000, name: "Randria Paul", tel: "0329988776", and: "Mpihira", sam: "Tanora", paid: true },
        { n: 3, price: 5000, name: "Randria Paul", sam: "Tanora" },
        { n: 5, price: 5000 },
        { n: 6, price: 20000, name: "Vola", sam: "Mpiandry", paid: false, used: true },
        { n: 7, price: 20000, paid: true },
        { n: 7, price: 20000 },
      ],
    },
    { name: "Sans billets", tickets: [] },
  ],
});

let admin: string;
beforeEach(async () => {
  await viderBase();
  admin = (await creerUtilisateur({ email: "admin@exemple.mg", roles: ["ADMIN"] })).id;
});
afterAll(() => testDb.$disconnect());

describe("lecture tolérante", () => {
  it("dates en plusieurs formats", () => {
    expect(lireDate("2026-03-12")).toBe("2026-03-12");
    expect(lireDate("12/03/2026")).toBe("2026-03-12");
    expect(lireDate("2026-03-11T22:30:00Z")).toBe("2026-03-12"); // heure de Madagascar
    expect(lireDate("2026-02-30")).toBeNull();
    expect(lireDate("bientôt")).toBeNull();
  });

  it("refuse un fichier qui n'est pas une sauvegarde", () => {
    const ctx = { personnes: [], motifs: [], sampana: [], evenements: [], nbOperations: 0 };
    expect(analyser([1, 2], ctx).remarques[0]?.code).toBe("fichierInvalide");
    expect(analyser({}, ctx).remarques.map((r) => r.code)).toContain("fichierVide");
    expect(analyser({ ops: "x" }, ctx).remarques.map((r) => r.code)).toContain("sectionInvalide");
  });
});

describe("aperçu", () => {
  it("résume et signale chaque ligne fautive sans rien écrire", async () => {
    const a = await svc.apercu(sauvegarde());
    expect(a.resume.operations).toMatchObject({ importees: 5, annulees: 1, ignorees: 3, encaissements: 112000, decaissements: 30000 });
    expect(a.resume.motifs.nouveaux).toBe(5); // Rakitra, Jiro sy rano, Fanatitra, Taxi, Divers (import)
    expect(a.resume.evenements).toMatchObject({ importes: 1, ignores: 1, billets: 7, attribues: 4, payes: 3, consommes: 2, montantPaye: 30000 });
    const codes = a.remarques.map((r) => `${r.section}:${r.ligne ?? "-"}:${r.code}`);
    expect(codes).toEqual(
      expect.arrayContaining([
        "people:2:telephoneIgnore",
        "people:3:nomManquant",
        "ops:5:dateInvalide",
        "ops:6:typeInvalide",
        "ops:7:montantInvalide",
        "ops:8:motifParDefaut",
        "events:1:numerosManquants",
        "events:1:billetsRejetes",
        "events:1:billetsPayesSansNom",
        "events:1:consommesNonPayes",
        "events:2:evenementSansBillets",
      ]),
    );
    expect(await testDb.personne.count()).toBe(0);
    expect(await testDb.operation.count()).toBe(0);
  });
});

describe("import", () => {
  it("importe personnes, caisse et billetterie de façon cohérente", async () => {
    const r = await svc.executer(sauvegarde(), { dejaVerses: true }, admin);
    expect(r.resume.erreurs).toBeGreaterThan(0);

    // Personnes : Rakoto retrouvé par téléphone dans les billets, pas de doublon.
    const personnes = await testDb.personne.findMany({ include: { sampana: { include: { sampana: true } } }, orderBy: { nom: "asc" } });
    expect(personnes.map((p) => p.nom)).toEqual(["Rakoto Jean", "Randria Paul", "Rasoa Marie", "Vola"]);
    const rakoto = personnes[0]!;
    expect([rakoto.telephone, rakoto.olomBoahosotra, rakoto.photoMime]).toEqual(["+261341122233", true, "image/png"]);
    expect(personnes[1]!.sampana.map((s) => s.sampana.libelle)).toEqual(["Tanora"]);
    expect(await testDb.sampana.findFirst({ where: { libelle: "Mpiandry" } })).not.toBeNull();

    // Caisse : ordre chronologique, numéros continus, annulation conservée, signature.
    const ops = await testDb.operation.findMany({ orderBy: { numero: "asc" }, include: { motif: true, signature: true } });
    expect(ops.map((o) => [o.date.toISOString().slice(0, 10), o.type, o.montant, o.origine, !!o.annuleeAt])).toEqual([
      ["2026-01-03", "E", 5000, "IMPORT", false],
      ["2026-01-05", "E", 100000, "IMPORT", false],
      ["2026-01-10", "D", 30000, "IMPORT", false],
      ["2026-01-12", "D", 2000, "IMPORT", true],
      ["2026-01-16", "E", 7000, "IMPORT", false],
    ]);
    expect(ops[2]!.signature?.nomSignataire).toBe("Rasoa Marie");
    expect(ops[3]!.motifAnnulation).toBe("Doublon");
    expect(ops[4]!.motif.libelle).toBe("Divers (import)");
    expect(await compta.solde()).toBe(82000);

    // Billetterie : numérotation 1 à 7, types par prix, paiements déjà versés.
    const ev = (await testDb.evenement.findFirstOrThrow({ include: { types: { orderBy: { numeroDebut: "asc" } } } }))!;
    expect(ev.types.map((t) => [t.prix, t.numeroDebut, t.numeroFin])).toEqual([
      [5000, 1, 5],
      [20000, 6, 7],
    ]);
    const st = await billetterie.statistiques(ev.id);
    expect(st).toMatchObject({ total: 7, attribues: 4, payes: 3, consommes: 2, recu: 30000, nonVerse: 0, resteAEncaisser: 5000 });
    const v = await testDb.versement.findFirstOrThrow();
    expect([v.importe, v.operationId, v.montant, v.nbBillets]).toEqual([true, null, 30000, 3]);
    await expect(billetterie.verser(ev.id, admin, preuve)).rejects.toMatchObject({ code: "rienAVerser" });

    expect(await testDb.journalAudit.count({ where: { action: "admin.import" } })).toBe(1);
  });

  it("réimporter le même fichier ne crée pas de doublon", async () => {
    await svc.executer(sauvegarde(), { dejaVerses: false }, admin);
    const avant = { p: await testDb.personne.count(), o: await testDb.operation.count(), e: await testDb.evenement.count(), m: await testDb.motif.count() };
    const r = await svc.executer(sauvegarde(), { dejaVerses: false }, admin);
    expect(r.remarques.map((x) => x.code)).toEqual(expect.arrayContaining(["caisseNonVide", "evenementExiste"]));
    expect({ p: await testDb.personne.count(), o: await testDb.operation.count(), e: await testDb.evenement.count(), m: await testDb.motif.count() }).toEqual(avant);
  });

  it("sans « déjà versés », les paiements importés restent à verser", async () => {
    await svc.executer({ events: sauvegarde().events }, { dejaVerses: false }, admin);
    const ev = await testDb.evenement.findFirstOrThrow();
    expect((await billetterie.statistiques(ev.id)).nonVerse).toBe(30000);
    expect(await billetterie.verser(ev.id, admin, preuve)).toMatchObject({ montant: 30000, nbBillets: 3 });
  });

  it("le résumé d'un plan vide est à zéro", () => {
    const plan = analyser({ ops: [] }, { personnes: [], motifs: [], sampana: [], evenements: [], nbOperations: 0 });
    expect(resumer(plan).operations.importees).toBe(0);
  });
});
