import { getTranslations } from "next-intl/server";
import { formatAriary } from "@/lib/money";
import type { BilletterieService } from "../service";

type Lignes = Awaited<ReturnType<BilletterieService["statistiques"]>>["parType"];

/** Détail par type de billet : quantités, encaissé et reste à encaisser. */
export async function TableauParType({ lignes }: { lignes: Lignes }) {
  const t = await getTranslations("evenements");
  const cols = [t("total"), t("attribues"), t("payes"), t("consommes"), t("restants"), t("recu"), t("resteAEncaisser")];
  return (
    <div className="relative overflow-x-auto px-2 pb-2">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="text-muted-foreground text-left text-xs">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">{t("type")}</th>
            {cols.map((c) => (
              <th key={c} scope="col" className="px-3 py-2 text-right font-medium">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-background divide-y">
          {lignes.map((l) => (
            <tr key={l.id}>
              <td className="px-3 py-2.5">
                <span className="block font-medium">{l.libelle ?? formatAriary(l.prix)}</span>
                <span className="text-muted-foreground tabular text-xs">
                  {l.libelle ? `${formatAriary(l.prix)} · ` : ""}
                  {t("numeros", { debut: l.numeroDebut, fin: l.numeroFin })}
                </span>
              </td>
              <td className="tabular px-3 py-2.5 text-right">{l.total}</td>
              <td className="tabular px-3 py-2.5 text-right">{l.attribues}</td>
              <td className="tabular px-3 py-2.5 text-right">{l.payes}</td>
              <td className="tabular px-3 py-2.5 text-right">{l.consommes}</td>
              <td className="tabular px-3 py-2.5 text-right">{l.restants}</td>
              <td className="tabular px-3 py-2.5 text-right font-medium">{formatAriary(l.recu, { suffix: false })}</td>
              <td className="tabular text-muted-foreground px-3 py-2.5 text-right">{formatAriary(l.resteAEncaisser, { suffix: false })}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
