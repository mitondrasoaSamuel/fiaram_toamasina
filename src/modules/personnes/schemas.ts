import { z } from "zod";
import { normaliserTelephone } from "@/modules/auth/identifiant";

export const PHOTO_TAILLE_MAX = 600 * 1024;

const texte = (max: number) =>
  z.string().trim().max(max).nullish().transform((v) => v || null);

/** Téléphone facultatif, normalisé en +261… ; refusé s'il est illisible. */
export const telephoneSchema = z
  .string()
  .trim()
  .max(30)
  .nullish()
  .transform((v) => v || null)
  .refine((v) => v === null || normaliserTelephone(v) !== null, "telephoneInvalide")
  .transform((v) => (v ? normaliserTelephone(v) : null));

export const personneSchema = z.object({
  nom: z.string().trim().min(2, "required").max(160),
  telephone: telephoneSchema,
  fivorimbavaka: texte(120),
  andraikitra: texte(120),
  olomBoahosotra: z.boolean(),
  autresInfos: texte(2000),
  sampanaIds: z.array(z.number().int().positive()).max(20),
  /** data URL : nouvelle photo ; "" : retirer ; absent : inchangée. */
  photo: z
    .string()
    .max(Math.ceil((PHOTO_TAILLE_MAX * 4) / 3) + 100, "fichierTropGros")
    .optional(),
});

export const modifierPersonneSchema = personneSchema.extend({ id: z.string().min(1).max(40) });

export const creationRapideSchema = z.object({
  nom: z.string().trim().min(2, "required").max(160),
  telephone: telephoneSchema,
});

export const idSchema = z.object({ id: z.string().min(1).max(40) });

export const rechercheRapideSchema = z.object({ q: z.string().trim().max(100) });

export const sampanaSchema = z.object({ libelle: z.string().trim().min(2, "required").max(80) });
export const renommerSampanaSchema = sampanaSchema.extend({ id: z.number().int().positive() });
export const basculerSampanaSchema = z.object({ id: z.number().int().positive(), actif: z.boolean() });

export type PersonneInput = z.input<typeof personneSchema>;
export type PersonneDonnees = z.output<typeof personneSchema>;

export type FiltresPersonnes = {
  q?: string;
  sampanaId?: number;
  archivees?: boolean;
  page?: number;
};
