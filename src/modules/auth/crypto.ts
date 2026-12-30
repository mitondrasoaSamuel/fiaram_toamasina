import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";

/** Paramètres argon2id (recommandations OWASP). */
const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hacherMotDePasse(mdp: string) {
  return hash(mdp, ARGON);
}

export async function verifierMotDePasse(hashStocke: string, mdp: string) {
  try {
    return await verify(hashStocke, mdp);
  } catch {
    return false;
  }
}

/** Hash factice pour garder un temps de réponse constant si l'utilisateur n'existe pas. */
let hashFactice: Promise<string> | null = null;
export function hashFacticeMotDePasse() {
  hashFactice ??= hash("mot-de-passe-factice", ARGON);
  return hashFactice;
}

/** Jeton aléatoire de 256 bits, encodé en base64url. */
export function genererJeton(): string {
  return randomBytes(32).toString("base64url");
}

export function sha256(v: string): string {
  return createHash("sha256").update(v).digest("hex");
}
