import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { lireSauvegarde } from "@/modules/administration/sauvegardes/service";
import { peut } from "@/modules/auth/permissions";
import { metaRequete, utilisateurCourant } from "@/modules/auth/session";

/** Téléchargement d'une sauvegarde (administrateur), journalisé. */
export async function GET(_req: Request, ctx: RouteContext<"/api/administration/sauvegardes/[nom]">) {
  const u = await utilisateurCourant();
  if (!u || !peut(u.roles, "admin.sauvegardes")) return new Response(null, { status: 403 });
  const { nom } = await ctx.params;
  const f = await lireSauvegarde(nom);
  if (!f) return new Response(null, { status: 404 });
  const { ip } = await metaRequete();
  await audit(db, { utilisateurId: u.id, action: "admin.sauvegarde.telecharger", entite: "Sauvegarde", entiteId: nom, ip });
  return new Response(f.flux, {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Length": String(f.taille),
      "Content-Disposition": `attachment; filename="${nom}"`,
      "Cache-Control": "no-store",
    },
  });
}
