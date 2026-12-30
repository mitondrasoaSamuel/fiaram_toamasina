import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { creerUtilisateur, testDb, viderBase } from "../setup/db";
import { audit } from "@/lib/audit";
import { verrouiller } from "@/lib/locks";
import { decoderImage } from "@/modules/administration/parametres/service";
import { creerParametresService } from "@/modules/administration/parametres/service";

beforeEach(viderBase);
afterAll(() => testDb.$disconnect());

describe("journal d'audit", () => {
  it("est en ajout seul : UPDATE et DELETE refusés par la base", async () => {
    await audit(testDb, { utilisateurId: null, action: "test", entite: "Test" });
    await expect(testDb.journalAudit.updateMany({ data: { action: "modifie" } })).rejects.toThrow();
    await expect(testDb.journalAudit.deleteMany()).rejects.toThrow();
    expect(await testDb.journalAudit.count()).toBe(1);
  });

  it("n'enregistre ni hash de mot de passe ni binaire", async () => {
    await audit(testDb, {
      utilisateurId: null,
      action: "test",
      entite: "Test",
      apres: { motDePasseHash: "secret", photo: new Uint8Array([1, 2, 3]) },
    });
    const j = await testDb.journalAudit.findFirstOrThrow();
    expect(j.apres).toEqual({ photo: "[binaire 3 o]" });
  });
});

describe("contraintes de la base", () => {
  it("un utilisateur a un e-mail ou un téléphone", async () => {
    await expect(
      testDb.utilisateur.create({ data: { nom: "X", motDePasseHash: "x" } }),
    ).rejects.toThrow();
  });

  it("montant d'opération strictement positif", async () => {
    const u = await creerUtilisateur({ email: "t@exemple.mg" });
    const motif = await testDb.motif.create({ data: { libelle: "Rakitra" } });
    const base = { date: new Date("2026-01-01"), type: "E" as const, motifId: motif.id, creeParId: u.id };
    await expect(testDb.operation.create({ data: { ...base, montant: 0 } })).rejects.toThrow();
    await expect(testDb.operation.create({ data: { ...base, montant: -100 } })).rejects.toThrow();
    await expect(testDb.operation.create({ data: { ...base, montant: 5000 } })).resolves.toBeTruthy();
  });

  it("antony unique sans tenir compte de la casse ni des accents", async () => {
    await testDb.motif.create({ data: { libelle: "Fanatitra" } });
    await expect(testDb.motif.create({ data: { libelle: "FANATITRA" } })).rejects.toThrow();
  });

  it("un billet payé doit avoir une personne et une date de paiement", async () => {
    const u = await creerUtilisateur({ email: "t@exemple.mg" });
    const ev = await testDb.evenement.create({ data: { libelle: "Sakafo", date: new Date("2026-06-01"), creeParId: u.id } });
    const type = await testDb.typeBillet.create({
      data: { evenementId: ev.id, prix: 5000, quantite: 10, numeroDebut: 1, numeroFin: 10 },
    });
    await expect(
      testDb.billet.create({ data: { evenementId: ev.id, typeId: type.id, numero: 1, statut: "PAYE" } }),
    ).rejects.toThrow();
    await expect(
      testDb.typeBillet.create({ data: { evenementId: ev.id, prix: 5000, quantite: 10, numeroDebut: 11, numeroFin: 25 } }),
    ).rejects.toThrow();
  });

  it("les verrous applicatifs existent", async () => {
    await testDb.$transaction(async (tx) => {
      await verrouiller(tx, "caisse");
      await verrouiller(tx, "billetterie");
    });
  });
});

describe("paramètres de l'église", () => {
  const PNG_1PX =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

  it("accepte un vrai PNG et refuse un faux", () => {
    expect(decoderImage(PNG_1PX, ["image/png"], 1024).mime).toBe("image/png");
    const faux = `data:image/png;base64,${Buffer.from("<script>alert(1)</script>").toString("base64")}`;
    expect(() => decoderImage(faux, ["image/png"], 1024)).toThrow("formatImage");
    expect(() => decoderImage(PNG_1PX, ["image/png"], 10)).toThrow("fichierTropGros");
  });

  it("modification journalisée", async () => {
    const u = await creerUtilisateur({ email: "admin@exemple.mg", roles: ["ADMIN"] });
    const svc = creerParametresService(testDb);
    const avant = await testDb.parametres.findUniqueOrThrow({ where: { id: 1 } });
    try {
      await svc.modifier(
        { nomEglise: "FJKM Test", sousTitre: null, couleurPrimaire: "#123456", couleurBandeau: "#0A0B0C", piedTicket: null, logo: PNG_1PX },
        u.id,
      );
      const m = await svc.marque();
      expect(m).toMatchObject({ nomEglise: "FJKM Test", couleurPrimaire: "#123456", aUnLogo: true });
      expect(await testDb.journalAudit.count({ where: { action: "admin.parametres.modifier" } })).toBe(1);
    } finally {
      await testDb.parametres.update({ where: { id: 1 }, data: { ...avant, modifieAt: undefined } });
    }
  });
});
