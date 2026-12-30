import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { versDateDb } from "@/lib/dates";
import { bornesPage, construirePage } from "@/lib/pagination";

export type FiltresJournal = {
  entite?: string;
  utilisateurId?: string;
  action?: string;
  /** Codes d'action dont le libellé affiché correspond à la recherche. */
  actionsLibelle?: string[];
  du?: string; // AAAA-MM-JJ (Madagascar)
  au?: string;
  page?: number;
};

const JOUR_MS = 24 * 3600 * 1000;
/** Minuit à Madagascar (UTC+3) en instant UTC. */
const debutJourMG = (iso: string) => new Date(versDateDb(iso).getTime() - 3 * 3600 * 1000);

/** Cible lisible d'une entrée : nom, libellé ou numéro, au lieu de l'identifiant technique. */
export type Cible = { type: "texte"; texte: string } | { type: "operation"; numero: number; libelle: string };

async function nomsDesCibles(db: PrismaClient, items: { entite: string; entiteId: string | null }[]) {
  const ids = (entite: string) => [...new Set(items.filter((i) => i.entite === entite && i.entiteId).map((i) => i.entiteId!))];
  const entiers = (entite: string) => ids(entite).map(Number).filter(Number.isInteger);
  const [personnes, utilisateurs, operations, evenements, motifs, sampana, versements, billets] = await Promise.all([
    ids("Personne").length ? db.personne.findMany({ where: { id: { in: ids("Personne") } }, select: { id: true, nom: true } }) : [],
    ids("Utilisateur").length ? db.utilisateur.findMany({ where: { id: { in: ids("Utilisateur") } }, select: { id: true, nom: true } }) : [],
    ids("Operation").length
      ? db.operation.findMany({ where: { id: { in: ids("Operation") } }, select: { id: true, numero: true, motif: { select: { libelle: true } } } })
      : [],
    ids("Evenement").length ? db.evenement.findMany({ where: { id: { in: ids("Evenement") } }, select: { id: true, libelle: true } }) : [],
    entiers("Motif").length ? db.motif.findMany({ where: { id: { in: entiers("Motif") } }, select: { id: true, libelle: true } }) : [],
    entiers("Sampana").length ? db.sampana.findMany({ where: { id: { in: entiers("Sampana") } }, select: { id: true, libelle: true } }) : [],
    ids("Versement").length
      ? db.versement.findMany({ where: { id: { in: ids("Versement") } }, select: { id: true, evenement: { select: { libelle: true } } } })
      : [],
    ids("Billet").length
      ? db.billet.findMany({ where: { id: { in: ids("Billet") } }, select: { id: true, numero: true, evenement: { select: { libelle: true } } } })
      : [],
  ]);
  const m = new Map<string, Cible>();
  const texte = (k: string, t: string) => m.set(k, { type: "texte", texte: t });
  for (const p of personnes) texte(`Personne:${p.id}`, p.nom);
  for (const u of utilisateurs) texte(`Utilisateur:${u.id}`, u.nom);
  for (const o of operations) m.set(`Operation:${o.id}`, { type: "operation", numero: o.numero, libelle: o.motif.libelle });
  for (const e of evenements) texte(`Evenement:${e.id}`, e.libelle);
  for (const x of motifs) texte(`Motif:${x.id}`, x.libelle);
  for (const x of sampana) texte(`Sampana:${x.id}`, x.libelle);
  for (const v of versements) texte(`Versement:${v.id}`, v.evenement.libelle);
  for (const b of billets) texte(`Billet:${b.id}`, `n° ${b.numero} · ${b.evenement.libelle}`);
  return m;
}

export function creerJournalService(db: PrismaClient) {
  return {
    async lister(f: FiltresJournal) {
      const { skip, take, page } = bornesPage(f.page ?? 1, 50);
      const at: Prisma.DateTimeFilter = {};
      if (f.du) at.gte = debutJourMG(f.du);
      if (f.au) at.lt = new Date(debutJourMG(f.au).getTime() + JOUR_MS);
      const where: Prisma.JournalAuditWhereInput = {
        ...(f.entite ? { entite: f.entite } : {}),
        ...(f.utilisateurId ? { utilisateurId: f.utilisateurId } : {}),
        ...(f.action
          ? { OR: [{ action: { contains: f.action } }, ...(f.actionsLibelle?.length ? [{ action: { in: f.actionsLibelle } }] : [])] }
          : {}),
        ...(f.du || f.au ? { at } : {}),
      };
      const [items, total] = await Promise.all([
        db.journalAudit.findMany({
          where,
          include: { utilisateur: { select: { nom: true } } },
          orderBy: { id: "desc" },
          skip,
          take,
        }),
        db.journalAudit.count({ where }),
      ]);
      const noms = await nomsDesCibles(db, items);
      return construirePage(
        items.map((j) => ({ ...j, cible: j.entiteId ? (noms.get(`${j.entite}:${j.entiteId}`) ?? null) : null })),
        total,
        page,
        50,
      );
    },

    async filtres() {
      const [entites, utilisateurs] = await Promise.all([
        db.journalAudit.groupBy({ by: ["entite"], orderBy: { entite: "asc" } }),
        db.utilisateur.findMany({ select: { id: true, nom: true }, orderBy: { nom: "asc" } }),
      ]);
      return { entites: entites.map((e) => e.entite), utilisateurs };
    },
  };
}
