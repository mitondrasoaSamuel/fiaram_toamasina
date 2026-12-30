const HEX = /^#[0-9a-fA-F]{6}$/;

/** Applique les couleurs configurées de l'église aux design tokens. */
export function BrandStyle({ primaire, bandeau }: { primaire: string; bandeau: string }) {
  // Valeurs validées en base ; on revérifie avant injection dans le CSS.
  const p = HEX.test(primaire) ? primaire : "#1F4E9E";
  const b = HEX.test(bandeau) ? bandeau : "#12306B";
  return <style>{`:root{--brand:${p};--brand-deep:${b};}`}</style>;
}
