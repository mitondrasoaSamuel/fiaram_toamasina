import { z } from "zod";
import { dateIsoSchema, montantSchema } from "@/modules/comptabilite/schemas";

/** Limites de taille (une église, pas un stade). */
export const QUANTITE_MAX_TYPE = 10_000;
export const BILLETS_MAX_EVENEMENT = 20_000;
export const PRIX_MAX = 10_000_000;

const id = z.string().min(1).max(40);
const ids = z.array(id).min(1, "aucunBillet").max(500);

export const typeBilletSchema = z.object({
  libelle: z
    .string()
    .trim()
    .max(80)
    .nullish()
    .transform((v) => v || null),
  prix: montantSchema.refine((n) => n <= PRIX_MAX, "prixTropGrand"),
  quantite: z.coerce.number().int("quantiteInvalide").min(1, "quantiteInvalide").max(QUANTITE_MAX_TYPE, "quantiteTropGrande"),
});

export const evenementSchema = z
  .object({
    libelle: z.string().trim().min(2, "required").max(160),
    date: dateIsoSchema,
    types: z.array(typeBilletSchema).min(1, "typeRequis").max(20),
  })
  .refine((e) => e.types.reduce((s, t) => s + t.quantite, 0) <= BILLETS_MAX_EVENEMENT, {
    path: ["types"],
    message: "tropDeBillets",
  });

export const modifierEvenementSchema = z.object({
  id,
  libelle: z.string().trim().min(2, "required").max(160),
  date: dateIsoSchema,
});

export const ajouterTypeSchema = typeBilletSchema.extend({ evenementId: id });
export const archiverEvenementSchema = z
  .object({
    id,
    archive: z.boolean(),
    nom: z.string().trim().max(160).optional(),
    remarque: z
      .string()
      .trim()
      .max(500)
      .nullish()
      .transform((v) => v || null),
    signature: z.string().max(300 * 1024 * 1.4).nullish(),
  })
  .superRefine((d, ctx) => {
    if (!d.archive) return;
    if (!d.nom || d.nom.length < 2) ctx.addIssue({ code: "custom", path: ["nom"], message: "required" });
    if (!d.signature) ctx.addIssue({ code: "custom", path: ["signature"], message: "clotureSignatureRequise" });
  });

export const attributionSchema = z.object({
  evenementId: id,
  typeId: id,
  personneId: id,
  nombre: z.coerce.number().int("nombreInvalide").min(1, "nombreInvalide").max(200, "nombreInvalide"),
  payer: z.boolean().default(false),
  /** Prendre les billets confiés à ce responsable (sinon : ceux sans responsable). */
  responsableId: id.nullish().transform((v) => v || null),
});

const numero = z.coerce.number().int("trancheInvalide").min(1, "trancheInvalide").max(BILLETS_MAX_EVENEMENT, "trancheInvalide");
/** Tranche de numéros confiée à un responsable (ex. 1 à 10). */
export const trancheResponsableSchema = z
  .object({ evenementId: id, personneId: id, de: numero, a: numero })
  .refine((t) => t.de <= t.a, { path: ["a"], message: "trancheInvalide" });

export const consommerSchema = z.object({ evenementId: id, billetIds: ids, nonPayes: z.boolean().default(false) });

export const selectionBilletsSchema = z.object({ evenementId: id, billetIds: ids });
export const reimpressionSchema = z.object({ billetIds: ids });
export const billetsPersonneSchema = z.object({ evenementId: id, personneId: id });
export const versementSchema = z.object({
  evenementId: id,
  nom: z.string().trim().min(2, "required").max(160),
  remarque: z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((v) => v || null),
  signature: z.string().min(1, "clotureSignatureRequise").max(300 * 1024 * 1.4),
});

export type NouvelEvenement = z.output<typeof evenementSchema>;
export type Attribution = z.output<typeof attributionSchema>;

export const STATUTS = ["DISPONIBLE", "RESERVE", "PAYE", "CONSOMME"] as const;
export type Statut = (typeof STATUTS)[number];
/** Filtre de la liste : les statuts, plus « consommé non payé ». */
export const FILTRES_STATUT = [...STATUTS, "CONSOMME_NON_PAYE"] as const;
export type FiltreStatut = (typeof FILTRES_STATUT)[number];

export type FiltresBillets = {
  evenementId: string;
  q?: string;
  typeId?: string;
  statut?: FiltreStatut;
  /** Id d'un responsable, ou « aucun » pour les billets sans responsable. */
  responsableId?: string;
  sampanaId?: number;
  page?: number;
};
