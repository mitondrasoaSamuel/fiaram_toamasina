import type { PrismaClient } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import type { Db } from "@/lib/db-factory";
import { decoderImage } from "@/lib/images";
import { LOGO_TAILLE_MAX, LOGO_TYPES, type parametresSchema } from "./schemas";
import type { z } from "zod";

export type Marque = {
  nomEglise: string;
  sousTitre: string | null;
  couleurPrimaire: string;
  couleurBandeau: string;
  piedTicket: string | null;
  aUnLogo: boolean;
  version: number; // pour invalider le cache du logo
};

const MARQUE_DEFAUT: Marque = {
  nomEglise: "Église",
  sousTitre: null,
  couleurPrimaire: "#1F4E9E",
  couleurBandeau: "#12306B",
  piedTicket: null,
  aUnLogo: false,
  version: 0,
};

export { decoderImage };

export const parametresRepository = {
  lire(db: Db) {
    return db.parametres.findUnique({ where: { id: 1 } });
  },
  lireLogo(db: Db) {
    return db.parametres.findUnique({ where: { id: 1 }, select: { logo: true, logoMime: true } });
  },
};

export function creerParametresService(db: PrismaClient) {
  return {
    async marque(): Promise<Marque> {
      const p = await parametresRepository.lire(db);
      if (!p) return MARQUE_DEFAUT;
      return {
        nomEglise: p.nomEglise,
        sousTitre: p.sousTitre,
        couleurPrimaire: p.couleurPrimaire,
        couleurBandeau: p.couleurBandeau,
        piedTicket: p.piedTicket,
        aUnLogo: !!p.logo,
        version: p.modifieAt.getTime(),
      };
    },

    async modifier(d: z.output<typeof parametresSchema>, utilisateurId: string) {
      const logo =
        d.logo === undefined
          ? undefined
          : d.logo === ""
            ? { logo: null, logoMime: null }
            : (() => {
                const img = decoderImage(d.logo, LOGO_TYPES, LOGO_TAILLE_MAX);
                return { logo: img.octets, logoMime: img.mime };
              })();

      await db.$transaction(async (tx) => {
        const avant = await parametresRepository.lire(tx);
        const apres = await tx.parametres.upsert({
          where: { id: 1 },
          create: { id: 1, nomEglise: d.nomEglise, sousTitre: d.sousTitre, couleurPrimaire: d.couleurPrimaire, couleurBandeau: d.couleurBandeau, piedTicket: d.piedTicket, ...logo },
          update: { nomEglise: d.nomEglise, sousTitre: d.sousTitre, couleurPrimaire: d.couleurPrimaire, couleurBandeau: d.couleurBandeau, piedTicket: d.piedTicket, ...logo },
        });
        await audit(tx, {
          utilisateurId,
          action: "admin.parametres.modifier",
          entite: "Parametres",
          entiteId: "1",
          avant,
          apres,
        });
      });
    },
  };
}
