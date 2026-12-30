import type { Role } from "@/generated/prisma/enums";

/** Liste exhaustive des permissions. Toute vérification se fait côté serveur. */
export const PERMISSIONS = [
  // Comptabilité
  "compta.lire",
  "compta.exporter",
  "compta.encaisser",
  "compta.decaisser",
  "compta.annuler",
  "compta.motifs.gerer",
  // Billetterie
  "billet.lire",
  "billet.exporter",
  "billet.evenements.gerer",
  "billet.attribuer",
  "billet.encaisser",
  "billet.retirer",
  "billet.consommer",
  "billet.reimprimer",
  "billet.verser", // « Verser en caisse »
  // Personnes
  "personnes.lire",
  "personnes.ecrire",
  "personnes.archiver",
  "personnes.sampana", // gérer la liste des sampana
  // Administration
  "admin.utilisateurs",
  "admin.parametres",
  "admin.audit",
  "admin.import",
  "admin.sauvegardes",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const COMPTA_ECRITURE: Permission[] = [
  "compta.lire",
  "compta.exporter",
  "compta.encaisser",
  "compta.decaisser",
  "compta.annuler",
  "compta.motifs.gerer",
];

const BILLET_ECRITURE: Permission[] = [
  "billet.lire",
  "billet.exporter",
  "billet.evenements.gerer",
  "billet.attribuer",
  "billet.encaisser",
  "billet.retirer",
  "billet.consommer",
  "billet.reimprimer",
];

const PERSONNES_ECRITURE: Permission[] = [
  "personnes.lire",
  "personnes.ecrire",
  "personnes.archiver",
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  ADMIN: PERMISSIONS,
  // Le versement en caisse est une écriture comptable : Trésorier et Admin.
  TRESORIER: [
    ...COMPTA_ECRITURE,
    "billet.lire",
    "billet.exporter",
    "billet.verser",
    ...PERSONNES_ECRITURE,
  ],
  RESPONSABLE_BILLETTERIE: [...BILLET_ECRITURE, ...PERSONNES_ECRITURE],
  LECTURE_SEULE: ["compta.lire", "compta.exporter", "billet.lire", "billet.exporter", "personnes.lire"],
};

export function permissionsDe(roles: readonly Role[]): Set<Permission> {
  const s = new Set<Permission>();
  for (const r of roles) for (const p of ROLE_PERMISSIONS[r]) s.add(p);
  return s;
}

export function peut(roles: readonly Role[], p: Permission): boolean {
  return roles.some((r) => ROLE_PERMISSIONS[r].includes(p));
}

export type Espace = "comptabilite" | "billetterie";

/** Espaces proposés après connexion, selon les droits. */
export function espacesAccessibles(roles: readonly Role[]): Espace[] {
  const e: Espace[] = [];
  if (peut(roles, "compta.lire")) e.push("comptabilite");
  if (peut(roles, "billet.lire")) e.push("billetterie");
  return e;
}

export const ROLES: Role[] = ["ADMIN", "TRESORIER", "RESPONSABLE_BILLETTERIE", "LECTURE_SEULE"];
