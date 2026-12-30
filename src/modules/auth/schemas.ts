import { z } from "zod";
import { lireIdentifiant } from "./identifiant";

/** Les messages sont des clés de traduction (namespace « errors »). */

export const identifiantSchema = z
  .string()
  .trim()
  .min(1, "required")
  .max(190)
  .refine((v) => lireIdentifiant(v) !== null, "identifiantInvalide");

export const motDePasseSchema = z
  .string()
  .min(10, "motDePasseCourt")
  .max(200)
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "motDePasseFaible");

export const connexionSchema = z.object({
  identifiant: identifiantSchema,
  motDePasse: z.string().min(1, "required").max(200),
});

export const motDePasseOublieSchema = z.object({
  identifiant: identifiantSchema,
});

export const reinitialiserSchema = z
  .object({
    jeton: z.string().min(20).max(100),
    motDePasse: motDePasseSchema,
    confirmation: z.string(),
  })
  .refine((v) => v.motDePasse === v.confirmation, {
    path: ["confirmation"],
    message: "confirmationDifferente",
  });

export type ConnexionInput = z.infer<typeof connexionSchema>;
export type ReinitialiserInput = z.infer<typeof reinitialiserSchema>;
