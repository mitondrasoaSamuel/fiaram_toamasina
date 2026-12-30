import type { MetadataRoute } from "next";

/** Application privée : aucun moteur de recherche ne doit l'explorer. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
