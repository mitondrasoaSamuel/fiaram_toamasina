import { z } from "zod";
import { MONTANT_MAX, parseAriary } from "@/lib/money";

export const SIGNATURE_TAILLE_MAX = 300 * 1024;
const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;

export const dateIsoSchema = z
  .string()
  .regex(DATE_ISO, "dateInvalide")
  .refine((v) => !Number.isNaN(new Date(`${v}T00:00:00Z`).getTime()) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), "dateInvalide");

/** Montant saisi « 15 000 » ou nombre → entier strictement positif. */
export const montantSchema = z
  .union([z.number(), z.string()])
  .transform((v, ctx) => {
    const n = typeof v === "number" ? v : parseAriary(v);
    if (n === null || !Number.isInteger(n) || n <= 0) {
      ctx.addIssue({ code: "custom", message: "montantInvalide" });
      return z.NEVER;
    }
    if (n > MONTANT_MAX) {
      ctx.addIssue({ code: "custom", message: "montantTropGrand" });
      return z.NEVER;
    }
    return n;
  });

const texteOptionnel = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);

export const libelleMotifSchema = z.string().trim().min(2, "required").max(160);

export const saisieSchema = z
  .object({
    type: z.enum(["E", "D"]),
    date: dateIsoSchema,
    montant: montantSchema,
    /** Antony existant… */
    motifId: z.number().int().positive().nullish(),
    /** …ou nouveau, créé à l'enregistrement. */
    motifLibelle: texteOptionnel(160),
    personneId: z.string().max(40).nullish().transform((v) => v || null),
    fanamarinana: texteOptionnel(500),
    /** Signature facultative (entrée ou sortie), avec le nom du signataire si connu. */
    signature: z
      .object({
        nom: texteOptionnel(160),
        image: z.string().max(SIGNATURE_TAILLE_MAX * 1.4),
      })
      .nullish()
      .transform((s) => (s?.image ? s : null)),
  })
  .superRefine((d, ctx) => {
    if (!d.motifId && !d.motifLibelle) ctx.addIssue({ code: "custom", path: ["motifId"], message: "motifRequis" });
  });

export type Saisie = z.output<typeof saisieSchema>;

export const annulationSchema = z.object({
  id: z.string().min(1).max(40),
  motif: z.string().trim().min(3, "motifAnnulationRequis").max(300),
});

export const motifSchema = z.object({ libelle: libelleMotifSchema });
export const renommerMotifSchema = z.object({ id: z.number().int().positive(), libelle: libelleMotifSchema });
export const basculerMotifSchema = z.object({ id: z.number().int().positive(), actif: z.boolean() });

export type FiltresCaisse = {
  du?: string | null;
  au?: string | null;
  type?: "E" | "D";
  motifId?: number;
  personneId?: string;
  /** Opérations annulées : masquées par défaut. */
  annulees?: "masquer" | "afficher" | "seules";
  page?: number;
};
