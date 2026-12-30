import { z } from "zod";

const couleur = z.string().regex(/^#[0-9a-fA-F]{6}$/, "couleurInvalide");

export const LOGO_TAILLE_MAX = 1024 * 1024;
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

export const parametresSchema = z.object({
  nomEglise: z.string().trim().min(2, "required").max(160),
  sousTitre: z.string().trim().max(200).nullish().transform((v) => v || null),
  couleurPrimaire: couleur,
  couleurBandeau: couleur,
  piedTicket: z.string().trim().max(200).nullish().transform((v) => v || null),
  /** Logo en base64 (data URL) ; "" = retirer ; absent = inchangé. */
  logo: z.string().max(Math.ceil((LOGO_TAILLE_MAX * 4) / 3) + 100, "fichierTropGros").optional(),
});

export type ParametresInput = z.input<typeof parametresSchema>;
