import { peut } from "@/modules/auth/permissions";
import { utilisateurCourant } from "@/modules/auth/session";
import { comptaService } from "@/modules/comptabilite";

/** Image de la signature d'un décaissement (réservée aux lecteurs de la caisse). */
export async function GET(_req: Request, ctx: RouteContext<"/api/fichiers/signatures/[id]">) {
  const u = await utilisateurCourant();
  if (!u || !peut(u.roles, "compta.lire")) return new Response(null, { status: 403 });
  const { id } = await ctx.params;
  const s = await comptaService.signature(id.slice(0, 40));
  if (!s) return new Response(null, { status: 404 });
  return new Response(Buffer.from(s.image), {
    headers: {
      "Content-Type": "image/png",
      // Une signature ne change jamais.
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
