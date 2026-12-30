import { db } from "@/lib/db";
import { parametresRepository } from "@/modules/administration/parametres/service";

/** Logo public (affiché sur la page de connexion). */
export async function GET() {
  const p = await parametresRepository.lireLogo(db);
  if (!p?.logo || !p.logoMime) return new Response(null, { status: 404 });
  return new Response(Buffer.from(p.logo), {
    headers: {
      "Content-Type": p.logoMime,
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
