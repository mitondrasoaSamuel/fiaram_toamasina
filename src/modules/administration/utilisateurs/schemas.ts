import { z } from "zod";
import { motDePasseSchema } from "@/modules/auth/schemas";
import { telephoneSchema } from "@/modules/personnes/schemas";

export const ROLES_VALEURS = ["ADMIN", "TRESORIER", "RESPONSABLE_BILLETTERIE", "LECTURE_SEULE"] as const;

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(190)
  .nullish()
  .transform((v) => v || null)
  .refine((v) => v === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "emailInvalide");

const champs = {
  nom: z.string().trim().min(2, "required").max(120),
  email: emailSchema,
  telephone: telephoneSchema,
  roles: z.array(z.enum(ROLES_VALEURS)).min(1, "roleRequis").max(4),
};

type AvecContact = { email: string | null; telephone: string | null };
const contactRequis = (d: AvecContact, ctx: z.RefinementCtx) => {
  if (!d.email && !d.telephone) ctx.addIssue({ code: "custom", path: ["email"], message: "contactRequis" });
};

export const creerUtilisateurSchema = z
  .object({
    ...champs,
    mode: z.enum(["lien", "motDePasse"]),
    motDePasse: z.string().max(200).optional(),
  })
  .superRefine((d, ctx) => {
    // Un nouveau compte se connecte avec son numéro de téléphone.
    if (!d.telephone) ctx.addIssue({ code: "custom", path: ["telephone"], message: "telephoneRequis" });
    if (d.mode === "motDePasse") {
      const r = motDePasseSchema.safeParse(d.motDePasse ?? "");
      if (!r.success) ctx.addIssue({ code: "custom", path: ["motDePasse"], message: r.error.issues[0]?.message ?? "required" });
    }
  });

export const modifierUtilisateurSchema = z
  .object({ ...champs, id: z.string().min(1).max(40) })
  .superRefine(contactRequis);

export const basculerActifSchema = z.object({ id: z.string().min(1).max(40), actif: z.boolean() });
export const idUtilisateurSchema = z.object({ id: z.string().min(1).max(40) });

export const changerMotDePasseSchema = z
  .object({
    actuel: z.string().min(1, "required").max(200),
    nouveau: motDePasseSchema,
    confirmation: z.string(),
  })
  .refine((v) => v.nouveau === v.confirmation, { path: ["confirmation"], message: "confirmationDifferente" });

export type CreerUtilisateur = z.output<typeof creerUtilisateurSchema>;
export type ModifierUtilisateur = z.output<typeof modifierUtilisateurSchema>;
