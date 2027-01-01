import { peut } from "@/modules/auth/permissions";
import { utilisateurCourant } from "@/modules/auth/session";
import { billetterieService } from "@/modules/billetterie";

/** Signature de la dernière clôture d'un événement. */
export async function GET(_req: Request, ctx: RouteContext<"/api/fichiers/clotures/[id]">) {
  const u = await utilisateurCourant();
  if (!u || !peut(u.roles, "billet.lire")) return new Response(null, { status: 403 });
  const { id } = await ctx.params;
  const e = await billetterieService.signatureCloture(id.slice(0, 40));
  if (!e?.clotureSignature) return new Response(null, { status: 404 });
  return new Response(Buffer.from(e.clotureSignature), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, max-age=60",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
