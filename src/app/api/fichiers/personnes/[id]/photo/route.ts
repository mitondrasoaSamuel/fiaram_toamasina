import { db } from "@/lib/db";
import { peut } from "@/modules/auth/permissions";
import { utilisateurCourant } from "@/modules/auth/session";
import { personnesRepository } from "@/modules/personnes/repository";

/** Photo d'une personne : réservée aux utilisateurs pouvant lire les personnes. */
export async function GET(_req: Request, ctx: RouteContext<"/api/fichiers/personnes/[id]/photo">) {
  const u = await utilisateurCourant();
  if (!u || !peut(u.roles, "personnes.lire")) return new Response(null, { status: 403 });
  const { id } = await ctx.params;
  const p = await personnesRepository.photo(db, id.slice(0, 40));
  if (!p?.photo || !p.photoMime) return new Response(null, { status: 404 });
  return new Response(Buffer.from(p.photo), {
    headers: {
      "Content-Type": p.photoMime,
      "Cache-Control": "private, max-age=86400",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
