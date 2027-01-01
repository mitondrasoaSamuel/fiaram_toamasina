import { getFormatter, getTranslations } from "next-intl/server";
import { audit } from "@/lib/audit";
import { aujourdhui } from "@/lib/dates";
import { db } from "@/lib/db";
import { DomainError } from "@/lib/errors";
import { lireMarque } from "@/modules/administration/parametres";
import { peut } from "@/modules/auth/permissions";
import { metaRequete, utilisateurCourant } from "@/modules/auth/session";
import { comptaService } from "@/modules/comptabilite";
import { genererPdf, genererXlsx, type Libelles } from "@/modules/comptabilite/export";
import { lireFiltresCaisse } from "@/modules/comptabilite/filtres";

/** Export de la caisse filtrée : ?format=xlsx|pdf + mêmes filtres que l'écran. */
export async function GET(req: Request) {
  const u = await utilisateurCourant();
  if (!u || !peut(u.roles, "compta.exporter")) return new Response(null, { status: 403 });

  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const formatFichier = sp.format === "pdf" ? "pdf" : "xlsx";
  const f = lireFiltresCaisse(sp);
  const [t, tErr, fmt, marque] = await Promise.all([getTranslations("caisse"), getTranslations("errors"), getFormatter(), lireMarque()]);

  let donnees;
  try {
    donnees = await comptaService.pourExport(f);
  } catch (e) {
    if (e instanceof DomainError) return new Response(tErr(e.code as "exportTropGros", e.params as never), { status: 422 });
    throw e;
  }

  const jour = (iso: string) => fmt.dateTime(new Date(`${iso}T12:00:00Z`), { dateStyle: "long", timeZone: "UTC" });
  const periode = f.du && f.au ? `${t("du")} ${jour(f.du)} ${t("au").toLowerCase()} ${jour(f.au)}` : f.du ? `${t("du")} ${jour(f.du)}` : f.au ? `${t("au")} ${jour(f.au)}` : t("tout");
  const tx = await getTranslations("registre");
  const l: Libelles = {
    titre: tx("titre"),
    eglise: marque.nomEglise,
    periode,
    genereLe: fmt.dateTime(new Date(), { dateStyle: "short", timeStyle: "short", timeZone: "Indian/Antananarivo" }),
    colonnes: {
      ordre: tx("ordre"),
      daty: tx("daty"),
      piece: tx("piece"),
      antony: tx("antony"),
      miditra: tx("miditra"),
      mivoaka: tx("mivoaka"),
      sisa: tx("sisa"),
      fanamarinana: tx("fanamarinana"),
    },
    montants: sp.montants === "ariary" ? "ariary" : "decimales",
    report: tx("report"),
    total: tx("total"),
    annulee: t("annulee").toUpperCase(),
    signataires: [tx("mpanamarina"), tx("mpiandraikitra"), tx("mpitamBola"), tx("mpitanTsoratra")],
    page: (n, total) => tx("page", { n, total }),
  };

  let corps: Buffer;
  if (formatFichier === "xlsx") {
    corps = await genererXlsx(donnees.items, donnees.totaux, l);
  } else {
    const ids = donnees.items.filter((o) => o.signature).map((o) => o.id);
    const sigs = ids.length
      ? await db.signature.findMany({ where: { operationId: { in: ids } }, select: { operationId: true, image: true } })
      : [];
    corps = await genererPdf(donnees.items, donnees.totaux, new Map(sigs.map((s) => [s.operationId, s.image])), l);
  }

  const { ip } = await metaRequete();
  await audit(db, {
    utilisateurId: u.id,
    action: "compta.exporter",
    entite: "Operation",
    apres: { format: formatFichier, du: f.du, au: f.au, type: f.type, motifId: f.motifId, personneId: f.personneId, annulees: f.annulees, lignes: donnees.items.length },
    ip,
  });

  const nom = `bokim-bola_${f.du ?? "debut"}_${f.au ?? aujourdhui()}.${formatFichier}`;
  return new Response(new Uint8Array(corps), {
    headers: {
      "Content-Type":
        formatFichier === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nom}"`,
      "Cache-Control": "no-store",
    },
  });
}
