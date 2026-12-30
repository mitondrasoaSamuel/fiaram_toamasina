import { db } from "@/lib/db";
import { parametresRepository } from "@/modules/administration/parametres/service";

/** /favicon.ico (demandé d'office par les navigateurs) : logo de l'église, sinon l'icône par défaut. */
export async function GET(req: Request) {
  const p = await parametresRepository.lireLogo(db);
  if (!p?.logo || !p.logoMime) return Response.redirect(new URL("/icone-eglise.svg", req.url), 307);
  return new Response(Buffer.from(p.logo), {
    headers: { "Content-Type": p.logoMime, "Cache-Control": "public, max-age=86400", "Content-Security-Policy": "default-src 'none'" },
  });
}
