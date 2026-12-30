import { describe, expect, it } from "vitest";
import { espacesAccessibles, peut, PERMISSIONS, permissionsDe, ROLE_PERMISSIONS } from "./permissions";

describe("RBAC", () => {
  it("l'administrateur a toutes les permissions", () => {
    expect(permissionsDe(["ADMIN"]).size).toBe(PERMISSIONS.length);
  });

  it("le trésorier gère la caisse et verse en caisse, sans gérer la billetterie", () => {
    expect(peut(["TRESORIER"], "compta.decaisser")).toBe(true);
    expect(peut(["TRESORIER"], "billet.verser")).toBe(true);
    expect(peut(["TRESORIER"], "billet.lire")).toBe(true);
    expect(peut(["TRESORIER"], "billet.attribuer")).toBe(false);
    expect(peut(["TRESORIER"], "billet.consommer")).toBe(false);
    expect(peut(["TRESORIER"], "admin.utilisateurs")).toBe(false);
  });

  it("le responsable billetterie n'a pas accès à la comptabilité ni au versement", () => {
    expect(peut(["RESPONSABLE_BILLETTERIE"], "billet.consommer")).toBe(true);
    expect(peut(["RESPONSABLE_BILLETTERIE"], "compta.lire")).toBe(false);
    expect(peut(["RESPONSABLE_BILLETTERIE"], "billet.verser")).toBe(false);
  });

  it("la lecture seule n'a aucune permission d'écriture", () => {
    const ecritures = ROLE_PERMISSIONS.LECTURE_SEULE.filter((p) => !/\.(lire|exporter)$/.test(p));
    expect(ecritures).toEqual([]);
  });

  it("les rôles se cumulent", () => {
    expect(peut(["LECTURE_SEULE", "RESPONSABLE_BILLETTERIE"], "billet.attribuer")).toBe(true);
  });

  it("espaces proposés selon les droits", () => {
    expect(espacesAccessibles(["TRESORIER"])).toEqual(["comptabilite", "billetterie"]);
    expect(espacesAccessibles(["RESPONSABLE_BILLETTERIE"])).toEqual(["billetterie"]);
    expect(espacesAccessibles(["LECTURE_SEULE"])).toEqual(["comptabilite", "billetterie"]);
    expect(espacesAccessibles([])).toEqual([]);
  });
});
