import { authService, utilisateurCourant } from "@/modules/auth/session";

/** Photo de profil d'un utilisateur : visible par tout utilisateur connecté (avatars). */
export async function GET(_req: Request, ctx: RouteContext<"/api/fichiers/utilisateurs/[id]">) {
  const u = await utilisateurCourant();
  if (!u) return new Response(null, { status: 403 });
  const { id } = await ctx.params;
  const p = await authService.photo(id.slice(0, 40));
  if (!p) return new Response(null, { status: 404 });
  return new Response(Buffer.from(p.image), {
    headers: {
      "Content-Type": p.mime,
      // L'URL porte la version (?v=…) : une nouvelle photo change d'adresse.
      "Cache-Control": "private, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
