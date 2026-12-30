import { redirect } from "next/navigation";
import { utilisateurCourant } from "@/modules/auth/session";

export default async function Accueil() {
  redirect((await utilisateurCourant()) ? "/espace" : "/connexion");
}
