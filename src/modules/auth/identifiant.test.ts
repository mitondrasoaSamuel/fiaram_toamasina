import { describe, expect, it } from "vitest";
import { formaterTelephone, lireIdentifiant, normaliserTelephone } from "./identifiant";
import { motDePasseSchema } from "./schemas";

describe("identifiant de connexion", () => {
  it.each([
    ["034 12 345 67", "+261341234567"],
    ["0341234567", "+261341234567"],
    ["+261 34 12 345 67", "+261341234567"],
    ["00261341234567", "+261341234567"],
    ["032-12-345-67", "+261321234567"],
  ])("normalise %s", (saisie, attendu) => {
    expect(normaliserTelephone(saisie)).toBe(attendu);
  });

  it("refuse un numéro invalide", () => {
    expect(normaliserTelephone("12345")).toBeNull();
    expect(lireIdentifiant("abc")).toBeNull();
  });

  it("e-mail en minuscules", () => {
    expect(lireIdentifiant("  Rasoa@Exemple.MG ")).toEqual({ type: "email", valeur: "rasoa@exemple.mg" });
    expect(lireIdentifiant("rasoa@")).toBeNull();
  });

  it("formate pour l'affichage", () => {
    expect(formaterTelephone("+261341234567")).toBe("034 12 345 67");
  });
});

describe("règles de mot de passe", () => {
  it("au moins 10 caractères, lettres et chiffres", () => {
    expect(motDePasseSchema.safeParse("court1").success).toBe(false);
    expect(motDePasseSchema.safeParse("seulementdeslettres").success).toBe(false);
    expect(motDePasseSchema.safeParse("1234567890").success).toBe(false);
    expect(motDePasseSchema.safeParse("Fiangonana2026").success).toBe(true);
  });
});
