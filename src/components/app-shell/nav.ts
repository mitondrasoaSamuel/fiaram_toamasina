import {
  BookOpenText,
  CalendarDays,
  ClipboardList,
  DatabaseBackup,
  LayoutDashboard,
  Network,
  Settings2,
  Tags,
  Ticket,
  UserCog,
  Users,
  Wallet,
  type LucideIcon, HandCoins } from "lucide-react";
import type { Espace, Permission } from "@/modules/auth/permissions";

export type NavCle =
  | "tableauDeBord"
  | "caisse"
  | "motifs"
  | "evenements"
  | "billets"
  | "responsables"
  | "personnes"
  | "sampana"
  | "utilisateurs"
  | "parametres"
  | "journal"
  | "import";

export type NavItem = {
  href: string;
  cle: NavCle;
  icon: LucideIcon;
  permission: Permission;
};

export type NavSection = {
  cle: "comptabilite" | "billetterie" | "personnes" | "administration";
  items: NavItem[];
};

const ESPACE: Record<Espace, NavSection> = {
  comptabilite: {
    cle: "comptabilite",
    items: [
      { href: "/comptabilite", cle: "tableauDeBord", icon: LayoutDashboard, permission: "compta.lire" },
      { href: "/comptabilite/caisse", cle: "caisse", icon: Wallet, permission: "compta.lire" },
      { href: "/comptabilite/antony", cle: "motifs", icon: Tags, permission: "compta.motifs.gerer" },
    ],
  },
  billetterie: {
    cle: "billetterie",
    items: [
      { href: "/billetterie", cle: "tableauDeBord", icon: LayoutDashboard, permission: "billet.lire" },
      { href: "/billetterie/evenements", cle: "evenements", icon: CalendarDays, permission: "billet.lire" },
      { href: "/billetterie/billets", cle: "billets", icon: Ticket, permission: "billet.lire" },
      { href: "/billetterie/responsables", cle: "responsables", icon: HandCoins, permission: "billet.lire" },
    ],
  },
};

const COMMUNES: NavSection[] = [
  {
    cle: "personnes",
    items: [
      { href: "/personnes", cle: "personnes", icon: Users, permission: "personnes.lire" },
      { href: "/personnes/sampana", cle: "sampana", icon: Network, permission: "personnes.sampana" },
    ],
  },
  {
    cle: "administration",
    items: [
      { href: "/administration/utilisateurs", cle: "utilisateurs", icon: UserCog, permission: "admin.utilisateurs" },
      { href: "/administration/parametres", cle: "parametres", icon: Settings2, permission: "admin.parametres" },
      { href: "/administration/journal", cle: "journal", icon: ClipboardList, permission: "admin.audit" },
      { href: "/administration/import", cle: "import", icon: DatabaseBackup, permission: "admin.import" },
    ],
  },
];

/** Sections du menu pour un espace, filtrées par permissions. */
export function sectionsPour(espace: Espace | null, permissions: ReadonlySet<Permission>): NavSection[] {
  const toutes = espace ? [ESPACE[espace], ...COMMUNES] : COMMUNES;
  return toutes
    .map((s) => ({ ...s, items: s.items.filter((i) => permissions.has(i.permission)) }))
    .filter((s) => s.items.length > 0);
}

/** Toutes les entrées (pour Ctrl+K et le fil d'Ariane). */
export function toutesLesEntrees(permissions: ReadonlySet<Permission>): (NavItem & { section: NavSection["cle"] })[] {
  return [ESPACE.comptabilite, ESPACE.billetterie, ...COMMUNES].flatMap((s) =>
    s.items.filter((i) => permissions.has(i.permission)).map((i) => ({ ...i, section: s.cle })),
  );
}

export function espaceDuChemin(chemin: string): Espace | null {
  if (chemin.startsWith("/comptabilite")) return "comptabilite";
  if (chemin.startsWith("/billetterie")) return "billetterie";
  return null;
}

export const ICONE_ESPACE: Record<Espace, LucideIcon> = {
  comptabilite: BookOpenText,
  billetterie: Ticket,
};
