import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { IMPORT_TAILLE_MAX } from "@/modules/administration/import/analyse";
import { importService } from "@/modules/administration/import";
import { memeOrigine } from "@/modules/administration/import/origine";
import { peut } from "@/modules/auth/permissions";
import { metaRequete, utilisateurCourant } from "@/modules/auth/session";
import { publierChangement } from "@/modules/temps-reel/publier";

const json = (corps: unknown, status = 200) => Response.json(corps, { status });

/**
 * Import de la sauvegarde JSON du prototype.
 *   POST ?etape=apercu              → résumé et remarques, rien n'est écrit
 *   POST ?etape=executer[&verses=1] → import en une transaction
 * Corps : le contenu brut du fichier JSON.
 */
export async function POST(req: Request) {
  const u = await utilisateurCourant();
  if (!u || !peut(u.roles, "admin.import")) return json({ erreur: "forbidden" }, 403);
  // Même origine uniquement (le cookie de session est déjà SameSite).
  if (!memeOrigine(req)) return json({ erreur: "forbidden" }, 403);

  const longueur = Number(req.headers.get("content-length") ?? 0);
  if (longueur > IMPORT_TAILLE_MAX) return json({ erreur: "fichierTropGros" }, 413);
  const texte = await req.text();
  if (texte.length > IMPORT_TAILLE_MAX) return json({ erreur: "fichierTropGros" }, 413);

  let brut: unknown;
  try {
    brut = JSON.parse(texte.replace(/^\uFEFF/, ""));
  } catch {
    return json({ erreur: "jsonInvalide" }, 422);
  }

  const sp = new URL(req.url).searchParams;
  if (sp.get("etape") === "executer") {
    const r = await importService.executer(brut, { dejaVerses: sp.get("verses") === "1" }, u.id);
    void publierChangement();
    return json(r);
  }
  const r = await importService.apercu(brut);
  const { ip } = await metaRequete();
  await audit(db, { utilisateurId: u.id, action: "admin.import.apercu", entite: "Import", apres: r.resume, ip });
  return json(r);
}
