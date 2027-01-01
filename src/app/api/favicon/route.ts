import { db } from "@/lib/db";
import { parametresRepository } from "@/modules/administration/parametres/service";

/** /favicon.ico (demandé d'office par les navigateurs) : logo de l'église, sinon l'icône par défaut. */
export async function GET() {
  const p = await parametresRepository.lireLogo(db);
  // Chemin relatif : derrière un proxy, req.url porte l'adresse interne du conteneur.
  if (!p?.logo || !p.logoMime) return new Response(null, { status: 307, headers: { Location: "/icone-eglise.svg" } });
  return new Response(Buffer.from(p.logo), {
    headers: { "Content-Type": p.logoMime, "Cache-Control": "public, max-age=86400", "Content-Security-Policy": "default-src 'none'" },
  });
}
