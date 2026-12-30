import type { Db } from "./db-factory";

export type AuditEntry = {
  utilisateurId: string | null;
  action: string; // ex. « auth.connexion », « compta.decaissement.creer »
  entite: string; // ex. « Utilisateur », « Operation »
  entiteId?: string | null;
  avant?: unknown;
  apres?: unknown;
  ip?: string | null;
};

/** Écrit une ligne au journal d'audit, dans la transaction de l'opération. */
export async function audit(tx: Db, e: AuditEntry) {
  await tx.journalAudit.create({
    data: {
      utilisateurId: e.utilisateurId,
      action: e.action,
      entite: e.entite,
      entiteId: e.entiteId ?? null,
      avant: e.avant === undefined ? undefined : toJson(e.avant),
      apres: e.apres === undefined ? undefined : toJson(e.apres),
      ip: e.ip ?? null,
    },
  });
}

/** Sérialise sans binaires (photos, signatures) ni secrets. */
function toJson(v: unknown) {
  return JSON.parse(
    JSON.stringify(v, (k, val) => {
      if (k === "motDePasseHash") return undefined;
      if (val instanceof Uint8Array) return `[binaire ${val.byteLength} o]`;
      if (val && typeof val === "object" && val.type === "Buffer") return "[binaire]";
      if (typeof val === "bigint") return val.toString();
      return val;
    }),
  );
}
