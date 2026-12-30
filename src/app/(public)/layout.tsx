import { redirect } from "next/navigation";
import { EgliseLogo } from "@/components/brand/eglise-logo";
import { LangueSwitch } from "@/components/app-shell/langue-switch";
import { lireMarque } from "@/modules/administration/parametres";
import { utilisateurCourant } from "@/modules/auth/session";

/** Pages publiques : fond gris clair, nom de l'église au-dessus d'une carte centrée. */
export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [marque, u] = await Promise.all([lireMarque(), utilisateurCourant()]);
  if (u) redirect("/espace");
  return (
    <div className="bg-canvas relative flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="absolute top-4 right-4">
        <LangueSwitch />
      </div>
      <header className="mb-7 flex flex-col items-center gap-3 text-center">
        <EgliseLogo marque={marque} className="size-12 rounded-xl" />
        <div>
          <p className="text-foreground text-xl font-semibold tracking-tight">{marque.nomEglise}</p>
          {marque.sousTitre ? (
            <p className="text-muted-foreground mt-0.5 text-sm">{marque.sousTitre}</p>
          ) : null}
        </div>
      </header>
      <main className="w-full max-w-[400px]">{children}</main>
    </div>
  );
}
