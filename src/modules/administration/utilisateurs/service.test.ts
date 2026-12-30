import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { creerUtilisateur, MDP_TEST, testDb, viderBase } from "../../../../tests/setup/db";
import { creerAuthService } from "@/modules/auth/service";
import { creerUtilisateurSchema, modifierUtilisateurSchema } from "./schemas";
import { creerUtilisateursService } from "./service";

const auth = creerAuthService(testDb);
const svc = creerUtilisateursService(testDb, auth);
const BASE = "http://localhost:3000";

let admin: string;
beforeEach(async () => {
  await viderBase();
  admin = (await creerUtilisateur({ email: "admin@exemple.mg", roles: ["ADMIN"] })).id;
});
afterAll(() => testDb.$disconnect());

const nouveau = (v: Record<string, unknown> = {}) =>
  creerUtilisateurSchema.parse({ nom: "Rabe Tresorier", email: "rabe@exemple.mg", telephone: "0340000099", roles: ["TRESORIER"], mode: "lien", ...v });

describe("validation", () => {
  it("exige un téléphone (l'e-mail ne suffit plus) et au moins un rôle", () => {
    const r = creerUtilisateurSchema.safeParse({ nom: "Rabe", email: "r@x.mg", roles: [], mode: "lien" });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.message).sort()).toEqual(["roleRequis", "telephoneRequis"]);
  });

  it("exige un mot de passe robuste en mode « mot de passe »", () => {
    const r = creerUtilisateurSchema.safeParse({ nom: "Rabe", telephone: "0341234567", roles: ["TRESORIER"], mode: "motDePasse", motDePasse: "court" });
    expect(r.error?.issues[0]?.path).toEqual(["motDePasse"]);
  });
});

describe("création", () => {
  it("mode lien : compte inutilisable tant que le lien n'est pas ouvert, puis connexion", async () => {
    const { id, lien } = await svc.creer(nouveau(), admin, BASE);
    expect(lien).toMatch(/^http:\/\/localhost:3000\/reinitialiser\/[\w-]{40,}$/);
    const token = await testDb.resetToken.findFirstOrThrow({ where: { utilisateurId: id } });
    // valable ~72 h
    expect(token.expireAt.getTime() - Date.now()).toBeGreaterThan(71 * 3600 * 1000);
    await auth.reinitialiser(lien!.split("/").pop()!, "Premier-mdp-2027");
    const s = await auth.connecter({ identifiant: "rabe@exemple.mg", motDePasse: "Premier-mdp-2027" });
    expect(s.utilisateur.roles).toEqual(["TRESORIER"]);
  });

  it("mode mot de passe : connexion directe", async () => {
    await svc.creer(nouveau({ mode: "motDePasse", motDePasse: "Initial-mdp-2027", email: null, telephone: "0331112233" }), admin, BASE);
    const s = await auth.connecter({ identifiant: "033 11 122 33", motDePasse: "Initial-mdp-2027" });
    expect(s.utilisateur.telephone).toBe("+261331112233");
  });

  it("e-mail et téléphone uniques", async () => {
    await svc.creer(nouveau({ telephone: "0341234567" }), admin, BASE);
    await expect(svc.creer(nouveau(), admin, BASE)).rejects.toMatchObject({ code: "emailPris" });
    await expect(svc.creer(nouveau({ email: "autre@exemple.mg", telephone: "034 12 345 67" }), admin, BASE)).rejects.toMatchObject({
      code: "telephonePris",
    });
  });
});

describe("protections des administrateurs", () => {
  it("un admin ne peut pas retirer son propre rôle d'administrateur ni se désactiver", async () => {
    const d = modifierUtilisateurSchema.parse({ id: admin, nom: "Admin", email: "admin@exemple.mg", roles: ["TRESORIER"] });
    await expect(svc.modifier(d, admin)).rejects.toMatchObject({ code: "soiMeme" });
    await expect(svc.basculerActif(admin, false, admin)).rejects.toMatchObject({ code: "soiMeme" });
  });

  it("il reste toujours au moins un administrateur actif", async () => {
    const autre = (await creerUtilisateur({ email: "admin2@exemple.mg", roles: ["ADMIN"] })).id;
    // admin2 retire les droits du premier admin : autorisé, il en reste un.
    await svc.modifier(modifierUtilisateurSchema.parse({ id: admin, nom: "Ex admin", email: "admin@exemple.mg", roles: ["LECTURE_SEULE"] }), autre);
    // On réactive le scénario : désactiver le dernier admin depuis un autre compte non-admin est refusé.
    await expect(svc.basculerActif(autre, false, admin)).rejects.toMatchObject({ code: "dernierAdmin" });
    const roles = await testDb.utilisateurRole.findMany({ where: { utilisateurId: autre } });
    expect(roles.map((r) => r.role)).toEqual(["ADMIN"]);
    expect((await testDb.utilisateur.findUniqueOrThrow({ where: { id: autre } })).actif).toBe(true);
  });

  it("modification journalisée avec avant/après", async () => {
    const { id } = await svc.creer(nouveau(), admin, BASE);
    await svc.modifier(modifierUtilisateurSchema.parse({ id, nom: "Rabe", email: "rabe@exemple.mg", roles: ["TRESORIER", "RESPONSABLE_BILLETTERIE"] }), admin);
    const j = await testDb.journalAudit.findFirstOrThrow({ where: { action: "admin.utilisateur.modifier" } });
    expect(j.avant).toMatchObject({ roles: ["TRESORIER"] });
    expect(j.apres).toMatchObject({ roles: ["RESPONSABLE_BILLETTERIE", "TRESORIER"] });
  });
});

describe("désactivation et lien", () => {
  it("désactiver ferme les sessions ; le lien est refusé pour un compte désactivé", async () => {
    const u = await creerUtilisateur({ email: "rasoa@exemple.mg" });
    const { jeton } = await auth.connecter({ identifiant: "rasoa@exemple.mg", motDePasse: MDP_TEST });
    await svc.basculerActif(u.id, false, admin);
    expect(await auth.validerSession(jeton)).toBeNull();
    expect(await testDb.session.count({ where: { utilisateurId: u.id } })).toBe(0);
    await expect(svc.lienReinitialisation(u.id, admin, BASE)).rejects.toMatchObject({ code: "compteInactif" });
    await svc.basculerActif(u.id, true, admin);
    await expect(svc.lienReinitialisation(u.id, admin, BASE)).resolves.toMatch(/reinitialiser/);
  });
});

describe("changer son mot de passe", () => {
  it("exige l'ancien, garde la session courante, ferme les autres", async () => {
    const u = await creerUtilisateur({ email: "rasoa@exemple.mg" });
    const a = await auth.connecter({ identifiant: "rasoa@exemple.mg", motDePasse: MDP_TEST });
    const b = await auth.connecter({ identifiant: "rasoa@exemple.mg", motDePasse: MDP_TEST });
    await expect(auth.changerMotDePasse(u.id, "faux", "Nouveau-mdp-2027", a.jeton)).rejects.toMatchObject({
      code: "motDePasseActuelFaux",
    });
    await auth.changerMotDePasse(u.id, MDP_TEST, "Nouveau-mdp-2027", a.jeton);
    expect(await auth.validerSession(a.jeton)).not.toBeNull();
    expect(await auth.validerSession(b.jeton)).toBeNull();
  });
});
