import { DomainError } from "./errors";

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

/**
 * Décode une image envoyée en data URL et vérifie le type réel (octets
 * magiques), pas seulement le type déclaré.
 */
export function decoderImage(dataUrl: string, typesAcceptes: readonly string[], tailleMax: number) {
  const m = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  const [, mime, b64] = m ?? [];
  if (!mime || !b64 || !typesAcceptes.includes(mime)) throw new DomainError("formatImage");
  const octets = Buffer.from(b64, "base64");
  if (octets.byteLength > tailleMax) throw new DomainError("fichierTropGros");
  if (!signatureImageValide(octets, mime)) throw new DomainError("formatImage");
  return { octets: new Uint8Array(octets), mime };
}

/** Vérifie les octets magiques : le type déclaré ne suffit pas. */
function signatureImageValide(b: Buffer, mime: string) {
  if (mime === "image/png") return b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mime === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (mime === "image/webp") return b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP";
  return false;
}
