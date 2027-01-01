import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { Providers } from "@/components/providers";
import { BrandStyle } from "@/components/brand/brand-style";
import { lireMarque } from "@/modules/administration/parametres";
import "./globals.css";

const plex = IBM_Plex_Sans({ variable: "--font-plex", subsets: ["latin"], weight: ["400", "500", "600"], display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const m = await lireMarque();
  return {
    title: { default: m.nomEglise, template: `%s · ${m.nomEglise}` },
    description: `Gestion comptable et billetterie — ${m.nomEglise}`,
    robots: { index: false, follow: false },
    // Favicon : le logo de l'église s'il a été envoyé (Paramètres), sinon l'icône par défaut.
    icons: m.aUnLogo
      ? { icon: `/api/fichiers/logo?v=${m.version}`, apple: `/api/fichiers/logo?v=${m.version}` }
      : { icon: "/icone-eglise.svg", apple: "/icone-eglise.svg" },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f4f6" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0f17" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [locale, marque] = await Promise.all([getLocale(), lireMarque()]);
  return (
    <html lang={locale} className={plex.variable} suppressHydrationWarning>
      <head>
        <BrandStyle primaire={marque.couleurPrimaire} bandeau={marque.couleurBandeau} />
      </head>
      {/* Des extensions (ColorZilla, Grammarly…) ajoutent des attributs à <body> : sans incidence. */}
      <body className="min-h-dvh" suppressHydrationWarning>
        <NextIntlClientProvider>
          <Providers>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
