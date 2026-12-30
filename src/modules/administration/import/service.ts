import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import { versDateDb } from "@/lib/dates";
import type { Db } from "@/lib/db-factory";
import { verrouiller } from "@/lib/locks";
import { analyser, resumer, type Contexte, type Plan, type Remarque, type Resume } from "./analyse";

/** Identifiant généré côté serveur, pour relier les lignes insérées par lots. */
const nouvelId = () => `imp${randomUUID().replace(/-/g, "").slice(0, 22)}`;

function* lots<T>(t: T[], taille: number) {
  for (let i = 0; i < t.length; i += taille) yield t.slice(i, i + taille);
}

export type Apercu = { resume: Resume; remarques: Remarque[]; remarquesTotal: number };
export const REMARQUES_MAX = 300;

async function contexte(db: Db): Promise<Contexte> {
  const [personnes, motifs, sampana, evenements, nbOperations] = await Promise.all([
    db.personne.findMany({ select: { id: true, nom: true, telephone: true }, orderBy: { creeAt: "asc" } }),
    db.motif.findMany({ select: { libelle: true } }),
    db.sampana.findMany({ select: { libelle: true } }),
    db.evenement.findMany({ select: { libelle: true } }),
    db.operation.count(),
  ]);
  return {
    personnes,
    motifs: motifs.map((m) => m.libelle),
    sampana: sampana.map((s) => s.libelle),
    evenements: evenements.map((e) => e.libelle),
    nbOperations,
  };
}

const apercuDe = (plan: Plan): Apercu => ({
  resume: resumer(plan),
  remarques: plan.remarques.slice(0, REMARQUES_MAX),
  remarquesTotal: plan.remarques.length,
});

export function creerImportService(db: PrismaClient) {
  return {
    /** Analyse sans rien écrire. */
    async apercu(brut: unknown): Promise<Apercu> {
      return apercuDe(analyser(brut, await contexte(db)));
    },

    /**
     * Importe tout ce qui est valide, en une seule transaction : en cas
     * d'erreur inattendue, rien n'est écrit.
     * @param dejaVerses les billets payés sont marqués « déjà versés en caisse »
     */
    async executer(brut: unknown, opts: { dejaVerses: boolean }, utilisateurId: string): Promise<Apercu> {
      return db.$transaction(
        async (tx) => {
          await verrouiller(tx, "billetterie");
          await verrouiller(tx, "caisse");
          // Ré-analyse dans la transaction : l'état a pu changer depuis l'aperçu.
          const plan = analyser(brut, await contexte(tx));
          const maintenant = new Date();

          // Sampana
          if (plan.sampanaNouveaux.length) {
            const ordre = (await tx.sampana.aggregate({ _max: { ordre: true } }))._max.ordre ?? 0;
            await tx.sampana.createMany({ data: plan.sampanaNouveaux.map((libelle, i) => ({ libelle, ordre: ordre + i + 1 })), skipDuplicates: true });
          }
          const sampanaId = new Map((await tx.sampana.findMany({ select: { id: true, libelle: true } })).map((s) => [s.libelle.toLowerCase(), s.id]));

          // Antony
          if (plan.motifsNouveaux.length) await tx.motif.createMany({ data: plan.motifsNouveaux.map((libelle) => ({ libelle })), skipDuplicates: true });
          const motifId = new Map((await tx.motif.findMany({ select: { id: true, libelle: true } })).map((m) => [m.libelle.toLowerCase(), m.id]));
          // Les antony de l'ancienne application restent actifs.
          await tx.motif.updateMany({ where: { libelle: { in: plan.operations.map((o) => o.motif) }, actif: false }, data: { actif: true } });

          // Personnes
          const idPersonne = new Map<string, string>();
          const nouvelles = plan.personnes.filter((p) => !p.existanteId);
          for (const p of plan.personnes) idPersonne.set(p.cle, p.existanteId ?? nouvelId());
          for (const lot of lots(nouvelles, 50)) {
            await tx.personne.createMany({
              data: lot.map((p) => ({
                id: idPersonne.get(p.cle)!,
                nom: p.nom,
                telephone: p.telephone,
                fivorimbavaka: p.fivorimbavaka,
                andraikitra: p.andraikitra,
                olomBoahosotra: p.olomBoahosotra,
                autresInfos: p.autresInfos,
                photo: p.photo ? new Uint8Array(p.photo.octets) : null,
                photoMime: p.photo?.mime ?? null,
              })),
            });
          }
          const liens = plan.personnes.flatMap((p) =>
            [...p.sampana].map((s) => ({ personneId: idPersonne.get(p.cle)!, sampanaId: sampanaId.get(s.toLowerCase())! })),
          );
          if (liens.length) await tx.personneSampana.createMany({ data: liens.filter((l) => l.sampanaId), skipDuplicates: true });

          // Opérations : insérées dans l'ordre chronologique, les numéros suivent.
          const idOp = plan.operations.map(() => nouvelId());
          for (const lot of lots(plan.operations.map((o, i) => ({ o, id: idOp[i]! })), 200)) {
            await tx.operation.createMany({
              data: lot.map(({ o, id }) => ({
                id,
                date: versDateDb(o.date),
                type: o.type,
                montant: o.montant,
                motifId: motifId.get(o.motif.toLowerCase())!,
                personneId: o.personneCle ? idPersonne.get(o.personneCle)! : null,
                origine: "IMPORT" as const,
                creeParId: utilisateurId,
                ...(o.annulation
                  ? { annuleeAt: maintenant, annuleeParId: utilisateurId, motifAnnulation: o.annulation === "—" ? "Annulée dans l'ancienne application" : o.annulation }
                  : {}),
              })),
            });
          }
          const signatures = plan.operations.flatMap((o, i) => (o.signature ? [{ operationId: idOp[i]!, nomSignataire: o.signature.nom, image: new Uint8Array(o.signature.image) }] : []));
          for (const lot of lots(signatures, 50)) await tx.signature.createMany({ data: lot });

          // Événements, types et billets
          for (const e of plan.evenements) {
            const ev = await tx.evenement.create({ data: { libelle: e.libelle, date: versDateDb(e.date), creeParId: utilisateurId } });
            const idType = new Map<number, string>();
            for (const [ordre, t] of e.types.entries()) {
              const id = nouvelId();
              await tx.typeBillet.create({
                data: { id, evenementId: ev.id, libelle: null, prix: t.prix, quantite: t.fin - t.debut + 1, numeroDebut: t.debut, numeroFin: t.fin, ordre },
              });
              for (let n = t.debut; n <= t.fin; n++) idType.set(n, id);
            }
            const payes = e.billets.filter((b) => b.statut === "PAYE" || b.statut === "CONSOMME");
            const montant = payes.reduce((s, b) => s + b.prix, 0);
            let versementId: string | null = null;
            if (opts.dejaVerses && montant > 0) {
              versementId = (
                await tx.versement.create({
                  data: { evenementId: ev.id, importe: true, montant, nbBillets: payes.length, creeParId: utilisateurId },
                })
              ).id;
            }
            for (const lot of lots(e.billets, 1000)) {
              await tx.billet.createMany({
                data: lot.map((b) => {
                  const attribue = b.statut !== "DISPONIBLE";
                  const paye = b.statut === "PAYE" || b.statut === "CONSOMME";
                  return {
                    evenementId: ev.id,
                    typeId: idType.get(b.numero)!,
                    numero: b.numero,
                    statut: b.statut,
                    personneId: attribue ? idPersonne.get(b.personneCle!)! : null,
                    attribueAt: attribue ? maintenant : null,
                    attribueParId: attribue ? utilisateurId : null,
                    payeAt: paye ? maintenant : null,
                    payeParId: paye ? utilisateurId : null,
                    montantPaye: paye ? b.prix : null,
                    consommeAt: b.statut === "CONSOMME" ? maintenant : null,
                    consommeParId: b.statut === "CONSOMME" ? utilisateurId : null,
                    versementId: paye ? versementId : null,
                  };
                }),
              });
            }
          }

          const apercu = apercuDe(plan);
          await audit(tx, { utilisateurId, action: "admin.import", entite: "Import", apres: { ...apercu.resume, dejaVerses: opts.dejaVerses } });
          return apercu;
        },
        { timeout: 300_000, maxWait: 20_000 },
      );
    },
  };
}

export type ImportService = ReturnType<typeof creerImportService>;
