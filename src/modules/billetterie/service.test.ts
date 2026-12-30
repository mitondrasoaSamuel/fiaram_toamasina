import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { creerUtilisateur, testDb, viderBase } from "../../../tests/setup/db";
import { creerComptaService } from "@/modules/comptabilite/service";
import { attributionSchema, evenementSchema } from "./schemas";
import { creerBilletterieService } from "./service";

const svc = creerBilletterieService(testDb);
const compta = creerComptaService(testDb);

let u: string;
let rakoto: string;
let rasoa: string;
beforeEach(async () => {
  await viderBase();
  u = (await creerUtilisateur({ email: "billet@exemple.mg", roles: ["RESPONSABLE_BILLETTERIE"] })).id;
  rakoto = (await testDb.personne.create({ data: { nom: "Rakoto", telephone: "+261341112233", sampana: { create: { sampanaId: 1 } } } })).id;
  rasoa = (await testDb.personne.create({ data: { nom: "Rasoa", telephone: "+261329998877" } })).id;
});
afterAll(() => testDb.$disconnect());

async function concert() {
  const e = await svc.creerEvenement(
    evenementSchema.parse({
      libelle: "Hira fiderana 2026",
      date: "2026-12-31",
      types: [
        { libelle: "Standard", prix: "5 000", quantite: 10 },
        { libelle: "VIP", prix: 20000, quantite: 3 },
      ],
    }),
    u,
  );
  const [standard, vip] = (await svc.obtenirEvenement(e.id))!.types;
  return { e, standard: standard!, vip: vip! };
}
const attribuer = (v: Record<string, unknown>) => attributionSchema.parse(v);

describe("événement", () => {
  it("numérotation continue d'un type à l'autre, billets tous disponibles", async () => {
    const { e, standard, vip } = await concert();
    expect([standard.numeroDebut, standard.numeroFin, vip.numeroDebut, vip.numeroFin]).toEqual([1, 10, 11, 13]);
    expect(await testDb.billet.count({ where: { evenementId: e.id, statut: "DISPONIBLE" } })).toBe(13);
    const t = await svc.ajouterType({ evenementId: e.id, libelle: "Ankizy", prix: 2000, quantite: 5 }, u);
    expect([t.numeroDebut, t.numeroFin]).toEqual([14, 18]);
  });

  it("valide prix et quantités", () => {
    const r = evenementSchema.safeParse({ libelle: "X1", date: "2026-12-31", types: [{ prix: "0", quantite: 0 }] });
    expect(r.success).toBe(false);
    expect(evenementSchema.safeParse({ libelle: "X1", date: "2026-12-31", types: [] }).error?.issues[0]?.message).toBe("typeRequis");
  });
});

describe("attribution", () => {
  it("prend les premiers numéros libres du type, réservés non payés", async () => {
    const { e, standard } = await concert();
    expect((await svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rakoto, nombre: 3 }), u)).numeros).toEqual([1, 2, 3]);
    expect((await svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rasoa, nombre: 2 }), u)).numeros).toEqual([4, 5]);
    // Un retrait libère le numéro 2, réutilisé en premier.
    const b2 = await testDb.billet.findFirstOrThrow({ where: { evenementId: e.id, numero: 2 } });
    await svc.retirer(e.id, [b2.id], u);
    expect((await svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rasoa, nombre: 1 }), u)).numeros).toEqual([2]);
    const st = await svc.statistiques(e.id);
    expect(st).toMatchObject({ total: 13, attribues: 5, reserves: 5, payes: 0, restants: 8, recu: 0, resteAEncaisser: 25000 });
  });

  it("refuse s'il ne reste pas assez de billets", async () => {
    const { e, vip } = await concert();
    await expect(svc.attribuer(attribuer({ evenementId: e.id, typeId: vip.id, personneId: rakoto, nombre: 4 }), u)).rejects.toMatchObject({
      code: "plusAssezDeBillets",
      params: { restants: 3 },
    });
    expect(await testDb.billet.count({ where: { evenementId: e.id, statut: { not: "DISPONIBLE" } } })).toBe(0);
  });

  it("des attributions simultanées ne donnent jamais le même billet deux fois", async () => {
    const { e, standard } = await concert();
    const r = await Promise.allSettled(
      Array.from({ length: 6 }, (_, i) =>
        svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: i % 2 ? rakoto : rasoa, nombre: 2 }), u),
      ),
    );
    const ok = r.filter((x) => x.status === "fulfilled").map((x) => (x as PromiseFulfilledResult<{ numeros: number[] }>).value.numeros).flat();
    expect(ok).toHaveLength(10);
    expect(new Set(ok).size).toBe(10);
    expect(r.filter((x) => x.status === "rejected")).toHaveLength(1);
  });

  it("refuse une personne archivée ou un événement archivé", async () => {
    const { e, standard } = await concert();
    await testDb.personne.update({ where: { id: rasoa }, data: { archiveeAt: new Date() } });
    await expect(svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rasoa, nombre: 1 }), u)).rejects.toMatchObject({ code: "personneInvalide" });
    await svc.archiverEvenement(e.id, true, u);
    await expect(svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rakoto, nombre: 1 }), u)).rejects.toMatchObject({ code: "evenementArchive" });
  });

  it("attribution payée immédiatement", async () => {
    const { e, vip } = await concert();
    await svc.attribuer(attribuer({ evenementId: e.id, typeId: vip.id, personneId: rakoto, nombre: 2, payer: true }), u);
    expect(await svc.statistiques(e.id)).toMatchObject({ payes: 2, recu: 40000, nonVerse: 40000, resteAEncaisser: 0 });
  });
});

describe("paiement, retrait, consommation", () => {
  it("cycle complet et règles", async () => {
    const { e, standard } = await concert();
    await svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rakoto, nombre: 3 }), u);
    const [b1, b2, b3] = await svc.billetsPersonne(e.id, rakoto);

    // Un billet non payé ne peut pas être consommé.
    await expect(svc.consommer(e.id, [b1!.id], u)).rejects.toMatchObject({ code: "billetNonPaye" });
    expect((await svc.payer(e.id, [b1!.id, b2!.id], u)).montant).toBe(10000);
    await expect(svc.payer(e.id, [b1!.id], u)).rejects.toMatchObject({ code: "billetPasReserve" });
    // Un billet payé ne peut pas être retiré ; un réservé oui.
    await expect(svc.retirer(e.id, [b1!.id], u)).rejects.toMatchObject({ code: "retraitImpossible" });
    await svc.retirer(e.id, [b3!.id], u);

    const t = await svc.consommer(e.id, [b1!.id, b2!.id], u);
    expect(t.map((x) => [x.numero, x.duplicata, x.personne, x.type, x.prix])).toEqual([
      [1, false, "Rakoto", "Standard", 5000],
      [2, false, "Rakoto", "Standard", 5000],
    ]);
    // Définitif : pas deux fois.
    await expect(svc.consommer(e.id, [b1!.id], u)).rejects.toMatchObject({ code: "dejaConsomme" });
    expect(await testDb.impressionTicket.count({ where: { duplicata: false } })).toBe(2);

    const d = await svc.reimprimer([b1!.id], u);
    expect(d[0]?.duplicata).toBe(true);
    expect(await testDb.impressionTicket.count({ where: { duplicata: true } })).toBe(1);
    expect(await testDb.journalAudit.count({ where: { action: "billet.reimprimer" } })).toBe(1);
    await expect(svc.reimprimer([b3!.id], u)).rejects.toMatchObject({ code: "billetNonConsomme" });
  });

  it("un billet d'un autre événement est refusé", async () => {
    const a = await concert();
    const b = await concert();
    await svc.attribuer(attribuer({ evenementId: b.e.id, typeId: b.standard.id, personneId: rakoto, nombre: 1 }), u);
    const [billet] = await svc.billetsPersonne(b.e.id, rakoto);
    await expect(svc.payer(a.e.id, [billet!.id], u)).rejects.toMatchObject({ code: "billetInconnu" });
  });
});

describe("recherche et filtres", () => {
  it("numéro exact, nom, téléphone, statut, sampana", async () => {
    const { e, standard, vip } = await concert();
    await svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rakoto, nombre: 2 }), u);
    await svc.attribuer(attribuer({ evenementId: e.id, typeId: vip.id, personneId: rasoa, nombre: 1, payer: true }), u);
    expect((await svc.listerBillets({ evenementId: e.id, q: "11" })).items.map((b) => b.numero)).toEqual([11]);
    expect((await svc.listerBillets({ evenementId: e.id, q: "rakoto" })).items.map((b) => b.numero)).toEqual([1, 2]);
    expect((await svc.listerBillets({ evenementId: e.id, q: "032 99 988" })).items.map((b) => b.numero)).toEqual([11]);
    expect((await svc.listerBillets({ evenementId: e.id, statut: "PAYE" })).total).toBe(1);
    expect((await svc.listerBillets({ evenementId: e.id, typeId: vip.id })).total).toBe(3);
    expect((await svc.listerBillets({ evenementId: e.id, sampanaId: 1 })).items.map((b) => b.numero)).toEqual([1, 2]);
  });
});

describe("verser en caisse", () => {
  it("encaisse les paiements non versés une seule fois", async () => {
    const { e, standard, vip } = await concert();
    await svc.attribuer(attribuer({ evenementId: e.id, typeId: vip.id, personneId: rakoto, nombre: 2, payer: true }), u);
    await svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rasoa, nombre: 1 }), u);

    const v1 = await svc.verser(e.id, u);
    expect(v1).toMatchObject({ montant: 40000, nbBillets: 2 });
    expect(await compta.solde()).toBe(40000);
    await expect(svc.verser(e.id, u)).rejects.toMatchObject({ code: "rienAVerser" });

    // Nouveau paiement → seul celui-ci est versé ensuite.
    const [b] = await svc.billetsPersonne(e.id, rasoa);
    await svc.payer(e.id, [b!.id], u);
    expect((await svc.statistiques(e.id)).nonVerse).toBe(5000);
    expect(await svc.verser(e.id, u)).toMatchObject({ montant: 5000, nbBillets: 1 });
    expect(await compta.solde()).toBe(45000);

    const ops = await testDb.operation.findMany({ include: { motif: true }, orderBy: { numero: "asc" } });
    expect(ops.map((o) => [o.type, o.montant, o.origine, o.motif.libelle])).toEqual([
      ["E", 40000, "VERSEMENT_BILLETTERIE", "Billetterie : Hira fiderana 2026"],
      ["E", 5000, "VERSEMENT_BILLETTERIE", "Billetterie : Hira fiderana 2026"],
    ]);
    // Un versement ne s'annule pas depuis la caisse.
    await expect(compta.annuler(ops[0]!.id, "test", u)).rejects.toMatchObject({ code: "operationVersement" });
  });

  it("deux versements simultanés ne comptent pas deux fois", async () => {
    const { e, vip } = await concert();
    await svc.attribuer(attribuer({ evenementId: e.id, typeId: vip.id, personneId: rakoto, nombre: 3, payer: true }), u);
    const r = await Promise.allSettled([svc.verser(e.id, u), svc.verser(e.id, u), svc.verser(e.id, u)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await compta.solde()).toBe(60000);
  });
});

describe("liste des événements", () => {
  it("recherche par nom (casse et accents ignorés) et sépare en cours / archivés", async () => {
    const { e } = await concert(); // « Hira fiderana 2026 »
    expect((await svc.listerEvenements({ q: "FIDÉRANA" })).map((x) => x.id)).toEqual([e.id]);
    expect(await svc.listerEvenements({ q: "concert" })).toEqual([]);
    await svc.archiverEvenement(e.id, true, u);
    expect(await svc.listerEvenements({ q: "fiderana" })).toEqual([]);
    expect((await svc.listerEvenements({ archives: true, q: "fiderana" })).map((x) => x.id)).toEqual([e.id]);
  });

  it("un événement clôturé : plus d'attribution, mais paiement et consommation possibles", async () => {
    const { e, standard } = await concert();
    await svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rakoto, nombre: 1 }), u);
    await svc.archiverEvenement(e.id, true, u);
    await expect(svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rakoto, nombre: 1 }), u)).rejects.toMatchObject({ code: "evenementArchive" });
    const [b] = await svc.billetsPersonne(e.id, rakoto);
    await svc.payer(e.id, [b!.id], u);
    expect((await svc.consommer(e.id, [b!.id], u))[0]?.numero).toBe(1);
  });
});
