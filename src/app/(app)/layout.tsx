import { cookies } from "next/headers";
import { AppShell } from "@/components/app-shell/app-shell";
import { TempsReel } from "@/modules/temps-reel/ui/temps-reel";
import { lireMarque } from "@/modules/administration/parametres";
import { espacesAccessibles, permissionsDe, type Espace } from "@/modules/auth/permissions";
import { exigerUtilisateur } from "@/modules/auth/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [u, marque, jar] = await Promise.all([exigerUtilisateur(), lireMarque(), cookies()]);
  const espaces = espacesAccessibles(u.roles);
  const dernier = jar.get("espace")?.value as Espace | undefined;
  return (
    <AppShell
      utilisateur={{ nom: u.nom, roles: u.roles, contact: u.email ?? u.telephone ?? "", photo: u.photo }}
      permissions={[...permissionsDe(u.roles)]}
      espaces={espaces}
      espaceParDefaut={dernier && espaces.includes(dernier) ? dernier : (espaces[0] ?? null)}
      replieInitial={jar.get("menu_replie")?.value === "1"}
      marque={marque}
    >
      <TempsReel />
      {children}
    </AppShell>
  );
}
