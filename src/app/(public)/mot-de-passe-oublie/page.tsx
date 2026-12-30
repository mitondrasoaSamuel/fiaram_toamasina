import { redirect } from "next/navigation";

/** Plus de « mot de passe oublié » en libre accès : l'administrateur génère un lien de réinitialisation (Utilisateurs). */
export default function Page() {
  redirect("/connexion");
}
