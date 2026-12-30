import type { Db } from "./db-factory";

export type CleVerrou = "caisse" | "billetterie" | "utilisateurs";

/**
 * Sérialise les écritures sensibles : verrouille la ligne `Verrou` jusqu'à
 * la fin de la transaction en cours (SELECT … FOR UPDATE).
 * À appeler en premier dans la transaction.
 */
export async function verrouiller(tx: Db, cle: CleVerrou) {
  const rows = await tx.$queryRaw<{ cle: string }[]>`
    SELECT cle FROM Verrou WHERE cle = ${cle} FOR UPDATE`;
  if (rows.length !== 1) throw new Error(`Verrou « ${cle} » absent`);
}
