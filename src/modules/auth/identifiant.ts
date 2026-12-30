/**
 * Identifiant de connexion : e-mail ou téléphone malgache.
 * Téléphones normalisés au format E.164 : « 034 12 345 67 » → « +261341234567 ».
 */

export type Identifiant =
  | { type: "email"; valeur: string }
  | { type: "telephone"; valeur: string };

export function normaliserTelephone(saisie: string): string | null {
  const chiffres = saisie.replace(/[\s.\-()]/g, "");
  let m = /^(?:\+261|00261|261)(\d{9})$/.exec(chiffres);
  if (m) return `+261${m[1]}`;
  m = /^0(\d{9})$/.exec(chiffres);
  if (m) return `+261${m[1]}`;
  // Numéro étranger au format international
  if (/^\+\d{8,15}$/.test(chiffres)) return chiffres;
  return null;
}

export function normaliserEmail(saisie: string): string {
  return saisie.trim().toLowerCase();
}

export function lireIdentifiant(saisie: string): Identifiant | null {
  const s = saisie.trim();
  if (s.includes("@")) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)
      ? { type: "email", valeur: normaliserEmail(s) }
      : null;
  }
  const tel = normaliserTelephone(s);
  return tel ? { type: "telephone", valeur: tel } : null;
}

/** « +261341234567 » → « 034 12 345 67 » pour l'affichage. */
export function formaterTelephone(e164: string | null | undefined): string {
  if (!e164) return "";
  const m = /^\+261(\d{2})(\d{2})(\d{3})(\d{2})$/.exec(e164);
  return m ? `0${m[1]} ${m[2]} ${m[3]} ${m[4]}` : e164;
}
