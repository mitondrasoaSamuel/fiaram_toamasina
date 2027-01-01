import { utilisateurCourant } from "@/modules/auth/session";

/** La passerelle vérifie la session avant d'accepter la connexion WebSocket. */
export async function GET() {
  const u = await utilisateurCourant();
  if (!u) return new Response(null, { status: 401 });
  return new Response(null, { status: 204 });
}
