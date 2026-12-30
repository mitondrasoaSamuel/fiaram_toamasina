/** Comptes de test créés dans la base de TEST uniquement. */
export const MDP_E2E = "E2e-Fiangonana-2026";

export const COMPTES = {
  admin: { email: "admin.e2e@eglise.test", nom: "Admin E2E", roles: ["ADMIN"] },
  tresorier: { email: "tresorier.e2e@eglise.test", nom: "Ravao Trésorière", roles: ["TRESORIER"] },
  billetterie: { email: "billet.e2e@eglise.test", nom: "Rabe Billetterie", roles: ["RESPONSABLE_BILLETTERIE"] },
  lecture: { telephone: "+261340000001", nom: "Rasoa Lecture", roles: ["LECTURE_SEULE"] },
} as const;

/** Mot de passe donné par l'admin au compte créé pendant le test « utilisateurs ». */
export const MDP_NOUVEAU_E2E = "Nouveau-compte-2027";
