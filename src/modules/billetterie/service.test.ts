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
const SIG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const cloture = { nom: "Rabe", signature: SIG, remarque: null };
const cloturer = (id: string) => svc.archiverEvenement(id, true, u, cloture);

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

  it("stock épuisé : crée les billets manquants à la suite, au même prix", async () => {
    const { e, standard, vip } = await concert(); // n° 1–10 Standard, 11–13 VIP
    // Dernier lot : il est simplement prolongé.
    const r = await svc.attribuer(attribuer({ evenementId: e.id, typeId: vip.id, personneId: rakoto, nombre: 4 }), u);
    expect(r).toEqual({ numeros: [11, 12, 13, 14], confies: [], crees: [14] });
    // Un autre prix : nouveau lot après le dernier numéro, compté avec le lot d'origine.
    const s = await svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rasoa, nombre: 11, payer: true }), u);
    expect(s.crees).toEqual([15]);
    const lots = (await svc.obtenirEvenement(e.id))!.types;
    expect(lots.map((l) => [l.libelle, l.numeroDebut, l.numeroFin, l.quantite])).toEqual([
      ["Standard", 1, 10, 10],
      ["VIP", 11, 14, 4],
      ["Standard", 15, 15, 1],
    ]);
    const stock = await svc.stockParPrix(e.id);
    expect(stock.prochainNumero).toBe(16);
    expect(stock.types.map((x) => x.libelle)).toEqual(["Standard", "VIP"]);
    expect((await svc.listerBillets({ evenementId: e.id, typeId: standard.id })).total).toBe(11);
    expect((await svc.statistiques(e.id)).recu).toBe(55000);
  });

  it("des attributions simultanées ne donnent jamais le même billet deux fois", async () => {
    const { e, standard } = await concert();
    const r = await Promise.allSettled(
      Array.from({ length: 6 }, (_, i) =>
        svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: i % 2 ? rakoto : rasoa, nombre: 2 }), u),
      ),
    );
    const ok = r.filter((x) => x.status === "fulfilled").map((x) => (x as PromiseFulfilledResult<{ numeros: number[] }>).value.numeros).flat();
    // 6 × 2 billets pour 10 en stock : les 2 derniers sont créés, sans doublon.
    expect(ok).toHaveLength(12);
    expect(new Set(ok).size).toBe(12);
    expect(r.filter((x) => x.status === "rejected")).toHaveLength(0);
  });

  it("refuse une personne archivée ou un événement archivé", async () => {
    const { e, standard } = await concert();
    await testDb.personne.update({ where: { id: rasoa }, data: { archiveeAt: new Date() } });
    await expect(svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rasoa, nombre: 1 }), u)).rejects.toMatchObject({ code: "personneInvalide" });
    await cloturer(e.id);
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

    await expect(svc.verser(e.id, u)).rejects.toMatchObject({ code: "clotureSignatureRequise" });
    const v1 = await svc.verser(e.id, u, cloture);
    expect(v1).toMatchObject({ montant: 40000, nbBillets: 2 });
    expect(await compta.solde()).toBe(40000);
    await expect(svc.verser(e.id, u, cloture)).rejects.toMatchObject({ code: "rienAVerser" });

    // Nouveau paiement → seul celui-ci est versé ensuite.
    const [b] = await svc.billetsPersonne(e.id, rasoa);
    await svc.payer(e.id, [b!.id], u);
    expect((await svc.statistiques(e.id)).nonVerse).toBe(5000);
    expect(await svc.verser(e.id, u, cloture)).toMatchObject({ montant: 5000, nbBillets: 1 });
    expect(await compta.solde()).toBe(45000);

    const ops = await testDb.operation.findMany({ include: { motif: true, signature: true }, orderBy: { numero: "asc" } });
    expect(ops.map((o) => [o.type, o.montant, o.origine, o.motif.libelle, o.signature?.nomSignataire])).toEqual([
      ["E", 40000, "VERSEMENT_BILLETTERIE", "Billetterie : Hira fiderana 2026", "Rabe"],
      ["E", 5000, "VERSEMENT_BILLETTERIE", "Billetterie : Hira fiderana 2026", "Rabe"],
    ]);
    expect(ops[0]!.fanamarinana).toContain("Rabe");
    expect(ops[0]!.fanamarinana).not.toContain("Clôture");
    // Un versement ne s'annule pas depuis la caisse.
    await expect(compta.annuler(ops[0]!.id, "test", u)).rejects.toMatchObject({ code: "operationVersement" });
  });

  it("deux versements simultanés ne comptent pas deux fois", async () => {
    const { e, vip } = await concert();
    await svc.attribuer(attribuer({ evenementId: e.id, typeId: vip.id, personneId: rakoto, nombre: 3, payer: true }), u);
    const r = await Promise.allSettled([svc.verser(e.id, u, cloture), svc.verser(e.id, u, cloture), svc.verser(e.id, u, cloture)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await compta.solde()).toBe(60000);
  });
});

describe("liste des événements", () => {
  it("recherche par nom (casse et accents ignorés) et sépare en cours / archivés", async () => {
    const { e } = await concert(); // « Hira fiderana 2026 »
    expect((await svc.listerEvenements({ q: "FIDÉRANA" })).map((x) => x.id)).toEqual([e.id]);
    expect(await svc.listerEvenements({ q: "concert" })).toEqual([]);
    await cloturer(e.id);
    expect(await svc.listerEvenements({ q: "fiderana" })).toEqual([]);
    expect((await svc.listerEvenements({ archives: true, q: "fiderana" })).map((x) => x.id)).toEqual([e.id]);
  });

  it("la clôture verse en caisse l'argent déjà payé et garde le nom", async () => {
    const { e, vip } = await concert();
    await svc.attribuer(attribuer({ evenementId: e.id, typeId: vip.id, personneId: rakoto, nombre: 1, payer: true }), u);
    await expect(svc.archiverEvenement(e.id, true, u)).rejects.toMatchObject({ code: "clotureSignatureRequise" });
    const verse = await cloturer(e.id);
    expect(verse).toMatchObject({ montant: 20000, nbBillets: 1 });
    expect(await compta.solde()).toBe(20000);
    expect((await svc.statistiques(e.id)).nonVerse).toBe(0);
    const evenement = await svc.obtenirEvenement(e.id);
    expect(evenement?.archiveAt).not.toBeNull();
    expect(evenement?.clotureNom).toBe("Rabe");
    expect(evenement && "clotureSignature" in evenement).toBe(false);
  });

  it("le tableau de bord additionne les événements en cours", async () => {
    const a = await concert();
    const b = await concert();
    await svc.attribuer(attribuer({ evenementId: a.e.id, typeId: a.vip.id, personneId: rakoto, nombre: 1, payer: true }), u);
    await svc.attribuer(attribuer({ evenementId: b.e.id, typeId: b.standard.id, personneId: rasoa, nombre: 2, payer: true }), u);
    const bord = await svc.tableauDeBord();
    expect(bord).toMatchObject({ recu: 30000, payes: 3, nonVerse: 30000, evenements: expect.any(Array) });
    expect(bord.evenements).toHaveLength(2);
  });

  it("un événement clôturé : plus d'attribution, mais paiement et consommation possibles", async () => {
    const { e, standard } = await concert();
    await svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rakoto, nombre: 1 }), u);
    await cloturer(e.id);
    await expect(svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rakoto, nombre: 1 }), u)).rejects.toMatchObject({ code: "evenementArchive" });
    const [b] = await svc.billetsPersonne(e.id, rakoto);
    await svc.payer(e.id, [b!.id], u);
    expect((await svc.consommer(e.id, [b!.id], u))[0]?.numero).toBe(1);
  });
});

describe("responsables (vendeurs) et consommation avant paiement", () => {
  const tranche = (e: string, p: string, de: number, a: number) => ({ evenementId: e, personneId: p, de, a });

  it("confie des tranches, refuse les chevauchements, fait le bilan", async () => {
    const { e } = await concert(); // n° 1–10 Standard, 11–13 VIP
    expect(await svc.assignerResponsable(tranche(e.id, rakoto, 1, 4), u)).toEqual({ billets: 4 });
    await svc.assignerResponsable(tranche(e.id, rasoa, 8, 11), u);
    await expect(svc.assignerResponsable(tranche(e.id, rasoa, 3, 6), u)).rejects.toMatchObject({ code: "dejaResponsable" });
    await expect(svc.assignerResponsable(tranche(e.id, rasoa, 12, 20), u)).rejects.toMatchObject({ code: "trancheInvalide" });
    // Le même responsable peut étendre sa tranche
    await svc.assignerResponsable(tranche(e.id, rakoto, 3, 5), u);
    const r = await svc.responsables(e.id);
    expect(r.map((x) => [x.nom, x.tranches, x.total])).toEqual([
      ["Rakoto", [{ de: 1, a: 5 }], 5],
      ["Rasoa", [{ de: 8, a: 11 }], 4],
    ]);
    expect((await svc.listerBillets({ evenementId: e.id, responsableId: "aucun" })).items.map((b) => b.numero)).toEqual([6, 7, 12, 13]);
  });

  it("marks a sold ticket without a responsable as taken and refuses to assign it", async () => {
    const { e, standard } = await concert();
    await svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rasoa, nombre: 1 }), u);
    const carte = await svc.carteNumeros(e.id);
    expect(carte[0]).toMatchObject({ de: 1, a: 1, pris: true, responsableId: null });
    expect(carte[1]).toMatchObject({ de: 2, a: 13, pris: false });
    await expect(svc.assignerResponsable(tranche(e.id, rakoto, 1, 2), u)).rejects.toMatchObject({ code: "billetDejaPris" });
  });

  it("l'attribution prend dans le stock sans responsable, ou dans celui d'un responsable si demandé", async () => {
    const { e, standard } = await concert();
    await svc.assignerResponsable(tranche(e.id, rakoto, 1, 5), u);
    expect((await svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rasoa, nombre: 2 }), u)).numeros).toEqual([6, 7]);
    const viaRakoto = await svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rasoa, nombre: 2, responsableId: rakoto }), u);
    expect(viaRakoto.numeros).toEqual([1, 2]);
    const b = await testDb.billet.findFirstOrThrow({ where: { evenementId: e.id, numero: 1 } });
    expect([b.personneId, b.responsableId, b.statut]).toEqual([rasoa, rakoto, "RESERVE"]);
  });

  it("responsable à court : on lui confie un billet libre, puis un nouveau quand tout est pris", async () => {
    const { e, standard } = await concert();
    await svc.assignerResponsable(tranche(e.id, rakoto, 1, 9), u);
    const achat = (nombre: number, responsableId: string | null = rakoto) =>
      svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rasoa, nombre, responsableId }), u);
    await achat(9);
    // Il a tout vendu : le n° 10, libre, lui est ajouté.
    expect(await achat(1)).toEqual({ numeros: [10], confies: [10], crees: [] });
    // Plus aucun Standard : un nouveau billet (après les VIP), à son nom.
    expect(await achat(1)).toEqual({ numeros: [14], confies: [], crees: [14] });
    expect((await svc.responsables(e.id))[0]).toMatchObject({ total: 11, vendus: 11 });
    // Sans responsable et plus rien de libre : nouveau billet aussi.
    expect((await achat(1, null)).crees).toEqual([15]);
  });

  it("consommer sans paiement : refusé par défaut, accepté explicitement, puis encaissé plus tard", async () => {
    const { e, standard } = await concert();
    await svc.assignerResponsable(tranche(e.id, rakoto, 1, 3), u);
    await svc.attribuer(attribuer({ evenementId: e.id, typeId: standard.id, personneId: rasoa, nombre: 1 }), u); // n° 4 réservé
    const [b1, b4, b5] = await Promise.all(
      [1, 4, 5].map((n) => testDb.billet.findFirstOrThrow({ where: { evenementId: e.id, numero: n } })),
    );
    await expect(svc.consommer(e.id, [b4!.id], u)).rejects.toMatchObject({ code: "billetNonPaye" });
    // Sans acheteur ni responsable : impossible, personne à qui réclamer l'argent
    await expect(svc.consommer(e.id, [b5!.id], u, { nonPayes: true })).rejects.toMatchObject({ code: "billetSansResponsable" });

    const t = await svc.consommer(e.id, [b1!.id, b4!.id], u, { nonPayes: true });
    expect(t.map((x) => [x.numero, x.nonPaye, x.responsable])).toEqual([
      [1, true, "Rakoto"],
      [4, true, null],
    ]);
    let st = await svc.statistiques(e.id);
    expect(st).toMatchObject({ consommes: 2, consommesNonPayes: 2, montantConsommesNonPayes: 10000, payes: 0, recu: 0, resteAEncaisser: 10000 });
    expect((await svc.consommesNonPayes(e.id)).map((b) => b.numero)).toEqual([1, 4]);
    expect((await svc.listerBillets({ evenementId: e.id, statut: "CONSOMME_NON_PAYE" })).total).toBe(2);
    // Rien à verser : aucun argent reçu
    await expect(svc.verser(e.id, u, cloture)).rejects.toMatchObject({ code: "rienAVerser" });
    // Un responsable ne peut pas rendre un billet consommé dont il doit l'argent
    await expect(svc.retirerResponsable(tranche(e.id, rakoto, 1, 3), u)).rejects.toMatchObject({ code: "responsableNecessaire" });

    // Encaissement après coup : le billet reste consommé, désormais payé
    await svc.payer(e.id, [b1!.id], u);
    const apres = await testDb.billet.findUniqueOrThrow({ where: { id: b1!.id } });
    expect([apres.statut, apres.montantPaye, !!apres.payeAt]).toEqual(["CONSOMME", 5000, true]);
    st = await svc.statistiques(e.id);
    expect(st).toMatchObject({ consommesNonPayes: 1, payes: 1, recu: 5000, nonVerse: 5000 });
    expect((await svc.responsables(e.id))[0]).toMatchObject({ nom: "Rakoto", vendus: 1, payes: 1, consommesNonPayes: 0, recu: 5000 });
  });

  it("un responsable règle des billets sans nom d'acheteur", async () => {
    const { e } = await concert();
    await svc.assignerResponsable(tranche(e.id, rakoto, 1, 2), u);
    const billets = await testDb.billet.findMany({ where: { evenementId: e.id, numero: { in: [1, 2] } } });
    expect((await svc.payer(e.id, billets.map((b) => b.id), u)).montant).toBe(10000);
    const r = await svc.responsables(e.id);
    expect(r[0]).toMatchObject({ vendus: 2, payes: 2, recu: 10000, aEncaisser: 0 });
    // Payé sans acheteur : consommable directement
    const t = await svc.consommer(e.id, [billets[0]!.id], u);
    expect(t[0]?.nonPaye).toBe(false);
  });
});
