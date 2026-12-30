import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { creerUtilisateur, MDP_TEST, testDb, viderBase } from "../../../tests/setup/db";
import { sha256 } from "./crypto";
import { creerAuthService, LIMITE_ECHECS_IDENTIFIANT } from "./service";

const auth = creerAuthService(testDb);
const BASE = "http://localhost:3000";

beforeEach(viderBase);
afterAll(() => testDb.$disconnect());

describe("connexion", () => {
  it("par e-mail ou par téléphone", async () => {
    await creerUtilisateur({ email: "rasoa@exemple.mg", telephone: "+261341234567" });
    const a = await auth.connecter({ identifiant: "RASOA@exemple.mg", motDePasse: MDP_TEST });
    const b = await auth.connecter({ identifiant: "034 12 345 67", motDePasse: MDP_TEST });
    expect(a.utilisateur.roles).toEqual(["TRESORIER"]);
    expect(b.jeton).not.toBe(a.jeton);
  });

  it("stocke le hash du jeton, jamais le jeton", async () => {
    await creerUtilisateur({ email: "rasoa@exemple.mg" });
    const { jeton } = await auth.connecter({ identifiant: "rasoa@exemple.mg", motDePasse: MDP_TEST });
    const sessions = await testDb.session.findMany();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.id).toBe(sha256(jeton));
    expect(sessions[0]!.id).not.toBe(jeton);
  });

  it("même message pour un compte inconnu, un mauvais mot de passe ou un compte désactivé", async () => {
    await creerUtilisateur({ email: "rasoa@exemple.mg" });
    await creerUtilisateur({ email: "inactif@exemple.mg", actif: false });
    for (const [identifiant, motDePasse] of [
      ["inconnu@exemple.mg", MDP_TEST],
      ["rasoa@exemple.mg", "mauvais-mdp-123"],
      ["inactif@exemple.mg", MDP_TEST],
    ] as const) {
      await expect(auth.connecter({ identifiant, motDePasse })).rejects.toMatchObject({ code: "identifiantsInvalides" });
    }
    expect(await testDb.session.count()).toBe(0);
  });

  it("bloque après trop d'échecs, même avec le bon mot de passe", async () => {
    await creerUtilisateur({ email: "rasoa@exemple.mg" });
    for (let i = 0; i < LIMITE_ECHECS_IDENTIFIANT; i++) {
      await expect(auth.connecter({ identifiant: "rasoa@exemple.mg", motDePasse: "faux-mdp-000" })).rejects.toBeTruthy();
    }
    await expect(auth.connecter({ identifiant: "rasoa@exemple.mg", motDePasse: MDP_TEST })).rejects.toMatchObject({
      code: "tropDeTentatives",
    });
  });

  it("journalise connexions et échecs", async () => {
    const u = await creerUtilisateur({ email: "rasoa@exemple.mg" });
    await auth.connecter({ identifiant: "rasoa@exemple.mg", motDePasse: MDP_TEST });
    await auth.connecter({ identifiant: "rasoa@exemple.mg", motDePasse: "faux" }).catch(() => {});
    const actions = (await testDb.journalAudit.findMany({ orderBy: { id: "asc" } })).map((j) => [j.action, j.utilisateurId]);
    expect(actions).toEqual([
      ["auth.connexion", u.id],
      ["auth.connexion.echec", u.id],
    ]);
  });
});

describe("session", () => {
  it("valide, puis invalide après déconnexion", async () => {
    await creerUtilisateur({ email: "rasoa@exemple.mg" });
    const { jeton } = await auth.connecter({ identifiant: "rasoa@exemple.mg", motDePasse: MDP_TEST });
    expect((await auth.validerSession(jeton))?.email).toBe("rasoa@exemple.mg");
    await auth.deconnecter(jeton);
    expect(await auth.validerSession(jeton)).toBeNull();
  });

  it("refuse un jeton inconnu ou une session expirée", async () => {
    await creerUtilisateur({ email: "rasoa@exemple.mg" });
    const { jeton } = await auth.connecter({ identifiant: "rasoa@exemple.mg", motDePasse: MDP_TEST });
    expect(await auth.validerSession("jeton-invente")).toBeNull();
    await testDb.session.updateMany({ data: { expireAt: new Date(Date.now() - 1000) } });
    expect(await auth.validerSession(jeton)).toBeNull();
    expect(await testDb.session.count()).toBe(0);
  });

  it("un compte désactivé perd sa session immédiatement", async () => {
    const u = await creerUtilisateur({ email: "rasoa@exemple.mg" });
    const { jeton } = await auth.connecter({ identifiant: "rasoa@exemple.mg", motDePasse: MDP_TEST });
    await testDb.utilisateur.update({ where: { id: u.id }, data: { actif: false } });
    expect(await auth.validerSession(jeton)).toBeNull();
  });
});

describe("mot de passe oublié", () => {
  const jetonDuLien = (lien: string) => lien.split("/").pop()!;

  it("le lien change le mot de passe une seule fois et ferme les sessions", async () => {
    const u = await creerUtilisateur({ email: "rasoa@exemple.mg" });
    const { jeton: session } = await auth.connecter({ identifiant: "rasoa@exemple.mg", motDePasse: MDP_TEST });
    const lien = await auth.creerLienReinitialisation(u.id, BASE, null);
    const jeton = jetonDuLien(lien);

    expect(await auth.jetonReinitialisationValide(jeton)).toBe(true);
    await auth.reinitialiser(jeton, "Nouveau-mdp-2027");

    expect(await auth.validerSession(session)).toBeNull();
    await expect(auth.reinitialiser(jeton, "Encore-un-mdp-2028")).rejects.toMatchObject({ code: "lienInvalide" });
    await expect(auth.connecter({ identifiant: "rasoa@exemple.mg", motDePasse: MDP_TEST })).rejects.toBeTruthy();
    const ok = await auth.connecter({ identifiant: "rasoa@exemple.mg", motDePasse: "Nouveau-mdp-2027" });
    expect(ok.utilisateur.id).toBe(u.id);
  });

  it("un lien expiré est refusé", async () => {
    const u = await creerUtilisateur({ email: "rasoa@exemple.mg" });
    const jeton = jetonDuLien(await auth.creerLienReinitialisation(u.id, BASE, null));
    await testDb.resetToken.updateMany({ data: { expireAt: new Date(Date.now() - 1) } });
    expect(await auth.jetonReinitialisationValide(jeton)).toBe(false);
    await expect(auth.reinitialiser(jeton, "Nouveau-mdp-2027")).rejects.toMatchObject({ code: "lienInvalide" });
  });

  it("la demande ne révèle pas si le compte existe", async () => {
    await expect(auth.demanderReinitialisation("personne@exemple.mg", BASE)).resolves.toBeUndefined();
    expect(await testDb.resetToken.count()).toBe(0);
  });

  it("un compte avec téléphone seulement obtient un jeton (transmis par l'admin)", async () => {
    await creerUtilisateur({ telephone: "+261341234567" });
    await auth.demanderReinitialisation("0341234567", BASE);
    expect(await testDb.resetToken.count()).toBe(1);
  });
});

describe("photo de profil", () => {
  const PNG =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

  it("enregistre, remplace puis retire la photo ; la session donne une URL versionnée", async () => {
    const u = await creerUtilisateur({ email: "photo@exemple.mg" });
    const { jeton } = await auth.connecter({ identifiant: "photo@exemple.mg", motDePasse: MDP_TEST }, {});
    expect((await auth.validerSession(jeton))?.photo).toBeNull();

    await auth.changerPhoto(u.id, PNG);
    const s1 = await auth.validerSession(jeton);
    expect(s1?.photo).toMatch(new RegExp(`^/api/fichiers/utilisateurs/${u.id}\\?v=\\d+$`));
    expect((await auth.photo(u.id))?.mime).toBe("image/png");

    await new Promise((r) => setTimeout(r, 5));
    await auth.changerPhoto(u.id, PNG);
    expect((await auth.validerSession(jeton))?.photo).not.toBe(s1?.photo); // nouvelle version : le cache est contourné

    await auth.changerPhoto(u.id, "");
    expect((await auth.validerSession(jeton))?.photo).toBeNull();
    expect(await auth.photo(u.id)).toBeNull();
    expect(await testDb.journalAudit.count({ where: { action: { in: ["auth.photo.changer", "auth.photo.retirer"] } } })).toBe(3);
  });

  it("refuse un fichier qui n'est pas une image", async () => {
    const u = await creerUtilisateur({ email: "photo2@exemple.mg" });
    await expect(auth.changerPhoto(u.id, "data:image/png;base64,QUJD")).rejects.toMatchObject({ code: "formatImage" });
  });
});
