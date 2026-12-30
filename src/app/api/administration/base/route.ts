import { Readable } from "node:stream";
import { createGzip } from "node:zlib";
import { audit } from "@/lib/audit";
import { aujourdhui } from "@/lib/dates";
import { db } from "@/lib/db";
import { genererDumpSql } from "@/modules/administration/sauvegardes/dump";
import { peut } from "@/modules/auth/permissions";
import { metaRequete, utilisateurCourant } from "@/modules/auth/session";

/** Téléchargement de toute la base (.sql.gz), réservé à l'administrateur et journalisé. */
export async function GET() {
  const u = await utilisateurCourant();
  if (!u || !peut(u.roles, "admin.sauvegardes")) return new Response(null, { status: 403 });
  const { ip } = await metaRequete();
  await audit(db, { utilisateurId: u.id, action: "admin.base.telecharger", entite: "Sauvegarde", ip });
  const flux = Readable.from(genererDumpSql()).pipe(createGzip({ level: 6 }));
  return new Response(Readable.toWeb(flux) as ReadableStream, {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="base_eglise_${aujourdhui()}.sql.gz"`,
      "Cache-Control": "no-store",
    },
  });
}
