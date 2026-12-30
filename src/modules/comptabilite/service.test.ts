import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { creerUtilisateur, testDb, viderBase } from "../../../tests/setup/db";
import { aujourdhui } from "@/lib/dates";
import { formatAriary } from "@/lib/money";
import { saisieSchema } from "./schemas";
import { creerComptaService } from "./service";

const svc = creerComptaService(testDb);
const SIG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

let u: string;
beforeEach(async () => {
  await viderBase();
  u = (await creerUtilisateur({ email: "tresorier@exemple.mg", roles: ["TRESORIER"] })).id;
});
afterAll(() => testDb.$disconnect());

const entree = (date: string, montant: number | string, v: Record<string, unknown> = {}) =>
  saisieSchema.parse({ type: "E", date, montant, motifLibelle: "Rakitra", ...v });
const sortie = (date: string, montant: number | string, v: Record<string, unknown> = {}) =>
  saisieSchema.parse({ type: "D", date, montant, motifLibelle: "Fanorenana", signature: { nom: "Rabe", image: SIG }, ...v });

describe("validation de la saisie", () => {
  it("lit « 15 000 » comme 15000 et refuse 0, négatif ou décimal", () => {
    expect(entree("2026-01-05", "15 000").montant).toBe(15000);
    for (const m of ["0", "-5", "12,5", "abc", 0]) {
      expect(saisieSchema.safeParse({ type: "E", date: "2026-01-05", montant: m, motifLibelle: "X1" }).success).toBe(false);
    }
  });

  it("exige un antony et une date valide ; la signature est facultative", () => {
    const r = saisieSchema.safeParse({ type: "D", date: "2026-02-30", montant: 1000 });
    expect(r.error?.issues.map((i) => i.message).sort()).toEqual(["dateInvalide", "motifRequis"]);
    expect(saisieSchema.parse({ type: "D", date: "2026-01-05", montant: 1000, motifLibelle: "X1", signature: { nom: "", image: "" } }).signature).toBeNull();
  });

  it("enregistre une sortie sans signature, et une entrée signée", async () => {
    await svc.saisir(entree("2026-01-05", 10000, { signature: { nom: null, image: SIG } }), u);
    const s = await svc.saisir(sortie("2026-01-05", 1000, { signature: null }), u);
    const ops = await testDb.operation.findMany({ include: { signature: true }, orderBy: { numero: "asc" } });
    expect(ops.map((o) => [o.type, o.signature?.nomSignataire ?? null])).toEqual([["E", "—"], ["D", null]]);
    expect(s.numero).toBe(ops[1]!.numero);
  });
});

describe("solde jamais négatif", () => {
  it("refuse une sortie supérieure au solde", async () => {
    await svc.saisir(entree("2026-01-05", 10000), u);
    await expect(svc.saisir(sortie("2026-01-06", 10001), u)).rejects.toMatchObject({ code: "soldeInsuffisant" });
    await svc.saisir(sortie("2026-01-06", 10000), u);
    expect(await svc.solde()).toBe(0);
  });

  it("refuse une sortie antidatée qui rendrait un jour passé négatif, même si le solde final suffit", async () => {
    await svc.saisir(entree("2026-01-10", 5000), u);
    await svc.saisir(entree("2026-03-01", 100000), u);
    // Au 15 janvier, seuls 5 000 Ar étaient en caisse.
    await expect(svc.saisir(sortie("2026-01-15", 6000), u)).rejects.toMatchObject({
      code: "soldeInsuffisant",
      params: { solde: formatAriary(5000) },
    });
    await svc.saisir(sortie("2026-01-15", 5000), u);
    // Antidater avant toute entrée : rien en caisse.
    await expect(svc.saisir(sortie("2026-01-01", 1), u)).rejects.toMatchObject({ code: "soldeInsuffisant" });
  });

  it("une sortie antidatée tient compte des sorties ultérieures", async () => {
    await svc.saisir(entree("2026-01-01", 10000), u);
    await svc.saisir(sortie("2026-02-01", 8000), u);
    // Au 15 janvier il y a 10 000 Ar, mais le 1er février il ne resterait que 2 000 − 3 000.
    await expect(svc.saisir(sortie("2026-01-15", 3000), u)).rejects.toMatchObject({ code: "soldeInsuffisant", params: { solde: formatAriary(2000) } });
    await svc.saisir(sortie("2026-01-15", 2000), u);
  });

  it("le même jour, une sortie se place après les entrées déjà saisies", async () => {
    await svc.saisir(entree("2026-01-01", 1000), u);
    await svc.saisir(entree("2026-01-02", 4000), u);
    await svc.saisir(sortie("2026-01-02", 5000), u);
    expect(await svc.solde()).toBe(0);
  });

  it("les annulations ne comptent plus", async () => {
    const e = await svc.saisir(entree("2026-01-01", 1000), u);
    await svc.saisir(entree("2026-01-01", 1000), u);
    await svc.annuler(e.id, "Doublon de saisie", u);
    await expect(svc.saisir(sortie("2026-01-02", 1500), u)).rejects.toMatchObject({ code: "soldeInsuffisant" });
  });

  it("deux sorties simultanées ne peuvent pas passer ensemble", async () => {
    await svc.saisir(entree("2026-01-01", 10000), u);
    const r = await Promise.allSettled([svc.saisir(sortie("2026-01-02", 7000), u), svc.saisir(sortie("2026-01-02", 7000), u)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await svc.solde()).toBe(3000);
  });

  it("refuse une date future", async () => {
    const demain = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    await expect(svc.saisir(entree(demain, 100), u)).rejects.toMatchObject({ code: "dateFuture" });
    await expect(svc.saisir(entree(aujourdhui(), 100), u)).resolves.toBeTruthy();
  });
});

describe("annulation", () => {
  it("garde la ligne, journalise, et refuse une seconde annulation", async () => {
    const e = await svc.saisir(entree("2026-01-01", 1000), u);
    await svc.annuler(e.id, "Erreur de montant", u);
    const op = await testDb.operation.findUniqueOrThrow({ where: { id: e.id } });
    expect(op.annuleeAt).not.toBeNull();
    expect(op.motifAnnulation).toBe("Erreur de montant");
    await expect(svc.annuler(e.id, "encore", u)).rejects.toMatchObject({ code: "dejaAnnulee" });
    expect(await testDb.journalAudit.count({ where: { action: "compta.annuler", entiteId: e.id } })).toBe(1);
  });

  it("refuse d'annuler une entrée déjà dépensée", async () => {
    const e = await svc.saisir(entree("2026-01-01", 1000), u);
    await svc.saisir(sortie("2026-01-02", 800), u);
    await expect(svc.annuler(e.id, "Erreur", u)).rejects.toMatchObject({ code: "annulationImpossible" });
  });

  it("annuler une sortie rend l'argent disponible", async () => {
    await svc.saisir(entree("2026-01-01", 1000), u);
    const s = await svc.saisir(sortie("2026-01-02", 1000), u);
    await svc.annuler(s.id, "Achat annulé", u);
    expect(await svc.solde()).toBe(1000);
  });
});

describe("antony, personne, signature et liste", () => {
  it("crée l'antony à la volée, retrouve un existant sans tenir compte des accents", async () => {
    await svc.saisir(entree("2026-01-01", 100, { motifLibelle: "Dîme" }), u);
    await svc.saisir(entree("2026-01-01", 100, { motifLibelle: "dime" }), u);
    expect(await testDb.motif.count({ where: { libelle: "Dîme" } })).toBe(1);
    expect(await testDb.operation.count()).toBe(2);
  });

  it("refuse un antony désactivé et une personne archivée", async () => {
    const m = await svc.creerMotif("Ancien", u);
    await svc.basculerMotif(m.id, false, u);
    await expect(svc.saisir(entree("2026-01-01", 100, { motifLibelle: null, motifId: m.id }), u)).rejects.toMatchObject({ code: "motifInvalide" });
    const p = await testDb.personne.create({ data: { nom: "Rasoa", archiveeAt: new Date() } });
    await expect(svc.saisir(entree("2026-01-01", 100, { personneId: p.id }), u)).rejects.toMatchObject({ code: "personneInvalide" });
  });

  it("antony unique", async () => {
    await svc.creerMotif("Jiro sy rano", u);
    await expect(svc.creerMotif("JIRO SY RANO", u)).rejects.toMatchObject({ code: "motifExiste" });
  });

  it("refuse une signature qui n'est pas un PNG", async () => {
    const faux = `data:image/png;base64,${Buffer.from("pas une image").toString("base64")}`;
    await svc.saisir(entree("2026-01-01", 1000), u);
    await expect(svc.saisir(sortie("2026-01-02", 10, { signature: { nom: "Rabe", image: faux } }), u)).rejects.toMatchObject({ code: "formatImage" });
  });

  it("liste : plus récent d'abord, vola sisa chronologique, filtres et totaux", async () => {
    const p = await testDb.personne.create({ data: { nom: "Rakoto" } });
    await svc.saisir(entree("2026-01-01", 10000), u);
    await svc.saisir(entree("2026-01-03", 5000, { personneId: p.id, motifLibelle: "Fanatitra" }), u);
    const s = await svc.saisir(sortie("2026-01-02", 4000), u); // antidatée, saisie après
    const annulee = await svc.saisir(entree("2026-01-04", 999), u);
    await svc.annuler(annulee.id, "Doublon", u);

    const r = await svc.lister({ annulees: "afficher" });
    expect(r.items.map((o) => [o.date.toISOString().slice(0, 10), o.montant, o.soldeApres])).toEqual([
      ["2026-01-04", 999, 11000],
      ["2026-01-03", 5000, 11000],
      ["2026-01-02", 4000, 6000],
      ["2026-01-01", 10000, 10000],
    ]);
    expect(r.totaux).toEqual({ encaissements: 15000, decaissements: 4000, nombre: 3 });
    expect(r.items.find((o) => o.id === s.id)?.signature?.nomSignataire).toBe("Rabe");

    // Par défaut les annulées sont masquées ; on peut ne voir qu'elles.
    expect((await svc.lister({})).total).toBe(r.total - 1);
    expect((await svc.lister({ annulees: "seules" })).items.map((o) => o.montant)).toEqual([999]);
    expect((await svc.lister({ type: "D" })).total).toBe(1);
    expect((await svc.lister({ personneId: p.id })).total).toBe(1);
    expect((await svc.lister({ du: "2026-01-02", au: "2026-01-03" })).totaux).toEqual({ encaissements: 5000, decaissements: 4000, nombre: 2 });
    // L'export exclut les annulées, sauf si on les demande.
    expect((await svc.pourExport({})).items.map((o) => o.soldeApres)).toEqual([10000, 6000, 11000]);
    expect((await svc.pourExport({ annulees: "afficher" })).items.map((o) => o.soldeApres)).toEqual([10000, 6000, 11000, 11000]);
  });
});
