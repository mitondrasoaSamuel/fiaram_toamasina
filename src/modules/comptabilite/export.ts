import ExcelJS from "exceljs";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { depuisDateDb } from "@/lib/dates";
import { formatAriary } from "@/lib/money";

export type LigneExport = {
  id: string;
  numero: number;
  date: Date;
  type: "E" | "D";
  montant: number;
  soldeApres: number;
  motif: { libelle: string };
  personne: { nom: string } | null;
  fanamarinana: string | null;
  annuleeAt: Date | null;
  motifAnnulation: string | null;
  signature: { nomSignataire: string } | null;
};

/** Registre « Bokim-bola » : colonnes et mentions, dans la langue de l'utilisateur. */
export type Libelles = {
  titre: string;
  eglise: string;
  periode: string;
  genereLe: string;
  colonnes: { ordre: string; daty: string; piece: string; antony: string; miditra: string; mivoaka: string; sisa: string; fanamarinana: string };
  /** « decimales » : 150 000,00 — « ariary » : 150 000 Ar. */
  montants: FormatMontants;
  report: string;
  total: string;
  annulee: string;
  signataires: [string, string, string, string];
  page: (n: number, total: number) => string;
};

const frDate = (d: Date) => depuisDateDb(d).split("-").reverse().join("/");
export type FormatMontants = "decimales" | "ariary";

/** Montant du registre : « 46 100,00 » (comme le cahier papier) ou « 46 100 Ar ». */
export const montantRegistre = (n: number, format: FormatMontants = "decimales") => {
  const base = formatAriary(n, { suffix: false }).replace(/[\u202f\u00a0]/g, " ");
  return format === "ariary" ? `${base} Ar` : `${base},00`;
};

function antonyTexte(o: LigneExport) {
  return o.personne ? `${o.motif.libelle} — ${o.personne.nom}` : o.motif.libelle;
}

function fanamarinanaTexte(o: LigneExport, l: Libelles) {
  // L'annulation d'abord : elle ne doit jamais être tronquée.
  return [o.annuleeAt ? `${l.annulee} : ${o.motifAnnulation ?? ""}` : null, o.signature?.nomSignataire, o.fanamarinana].filter(Boolean).join(" — ");
}

/** Solde avant la première ligne exportée (les lignes annulées ne comptent pas). */
export function soldeReport(lignes: LigneExport[]) {
  const o = lignes[0];
  if (!o) return 0;
  return o.soldeApres - (o.annuleeAt ? 0 : o.type === "E" ? o.montant : -o.montant);
}

// ——— Excel ———

export async function genererXlsx(lignes: LigneExport[], totaux: { encaissements: number; decaissements: number }, l: Libelles) {
  const wb = new ExcelJS.Workbook();
  wb.creator = l.eglise;
  wb.created = new Date();
  const ws = wb.addWorksheet(l.titre.slice(0, 31), { views: [{ state: "frozen", ySplit: 4 }] });
  const c = l.colonnes;
  ws.columns = [
    { key: "ordre", width: 8 },
    { key: "daty", width: 12 },
    { key: "piece", width: 8 },
    { key: "antony", width: 40 },
    { key: "miditra", width: 16 },
    { key: "mivoaka", width: 16 },
    { key: "sisa", width: 16 },
    { key: "fanamarinana", width: 40 },
  ];
  ws.mergeCells("A1:H1");
  ws.getCell("A1").value = `${l.titre} — ${l.eglise}`;
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.mergeCells("A2:H2");
  ws.getCell("A2").value = `${l.periode} · ${l.genereLe}`;
  ws.getCell("A2").font = { color: { argb: "FF667085" } };

  const entete = ws.getRow(4);
  entete.values = [c.ordre, c.daty, c.piece, c.antony, c.miditra, c.mivoaka, c.sisa, c.fanamarinana];
  entete.font = { bold: true, color: { argb: "FFFFFFFF" } };
  entete.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF12306B" } };
  ws.autoFilter = { from: "A4", to: "H4" };

  const format = l.montants === "ariary" ? '#,##0 "Ar"' : "#,##0.00";
  const report = soldeReport(lignes);
  if (report !== 0) {
    const r = ws.addRow({ antony: l.report, sisa: report });
    r.font = { bold: true };
    r.getCell("sisa").numFmt = format;
  }
  for (const [i, o] of lignes.entries()) {
    const r = ws.addRow({
      ordre: i + 1,
      daty: new Date(`${depuisDateDb(o.date)}T00:00:00Z`),
      piece: o.numero,
      antony: antonyTexte(o),
      miditra: o.type === "E" ? o.montant : 0,
      mivoaka: o.type === "D" ? o.montant : 0,
      sisa: o.soldeApres,
      fanamarinana: fanamarinanaTexte(o, l),
    });
    r.getCell("daty").numFmt = "dd/mm/yyyy";
    for (const k of ["miditra", "mivoaka", "sisa"]) r.getCell(k).numFmt = format;
    if (o.annuleeAt) r.font = { strike: true, color: { argb: "FF98A2B3" } };
  }
  const t = ws.addRow({ antony: l.total, miditra: totaux.encaissements, mivoaka: totaux.decaissements, sisa: lignes.at(-1)?.soldeApres ?? soldeReport(lignes) });
  t.font = { bold: true };
  for (const k of ["miditra", "mivoaka", "sisa"]) t.getCell(k).numFmt = format;
  t.border = { top: { style: "thin" } };

  ws.addRow([]);
  ws.addRow([]);
  const sig = ws.addRow(["", l.signataires[0], "", l.signataires[1], "", l.signataires[2], "", l.signataires[3]]);
  sig.font = { bold: true };

  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ——— PDF ———

/** Les polices standard PDF ne couvrent que WinAnsi : on remplace le reste. */
function pdfSur(s: string) {
  return s
    .replace(/[\u202f\u00a0\u2009]/g, " ")
    .replace(/\u2212/g, "-")
    .replace(/[^\x20-\x7E\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2026\u20ac\u0152\u0153]/g, "?");
}

function tronquer(texte: string, font: PDFFont, taille: number, largeur: number) {
  const s = pdfSur(texte);
  if (font.widthOfTextAtSize(s, taille) <= largeur) return s;
  let fin = s.length;
  while (fin > 0 && font.widthOfTextAtSize(`${s.slice(0, fin)}…`, taille) > largeur) fin--;
  return `${s.slice(0, fin)}…`;
}

/** Découpe un texte pour qu'il tienne dans la largeur, sans le tronquer. */
export function decouperLignes(texte: string, font: PDFFont, taille: number, largeur: number) {
  const s = pdfSur(texte).trim();
  if (!s) return [] as string[];
  const lignes: string[] = [];
  let courante = "";
  const ajouter = (morceau: string) => {
    const essai = courante ? `${courante} ${morceau}` : morceau;
    if (font.widthOfTextAtSize(essai, taille) <= largeur) {
      courante = essai;
      return;
    }
    if (courante) lignes.push(courante);
    if (font.widthOfTextAtSize(morceau, taille) <= largeur) {
      courante = morceau;
      return;
    }
    let reste = morceau;
    while (reste) {
      let n = reste.length;
      while (n > 1 && font.widthOfTextAtSize(reste.slice(0, n), taille) > largeur) n--;
      if (n < reste.length) lignes.push(reste.slice(0, n));
      else {
        courante = reste;
        return;
      }
      reste = reste.slice(n);
    }
    courante = "";
  };
  for (const mot of s.split(/\s+/)) ajouter(mot);
  if (courante) lignes.push(courante);
  return lignes;
}

/** Registre de caisse en A4 portrait, comme le cahier « Bokim-bola ». */
export async function genererPdf(
  lignes: LigneExport[],
  totaux: { encaissements: number; decaissements: number },
  signatures: Map<string, Uint8Array>,
  l: Libelles,
) {
  const doc = await PDFDocument.create();
  doc.setTitle(`${l.titre} — ${l.periode}`);
  doc.setAuthor(l.eglise);
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const gras = await doc.embedFont(StandardFonts.HelveticaBold);

  const [L, H] = [595.28, 841.89];
  const marge = 28;
  const taille = 7.5;
  const hLigne = 17;
  const encre = rgb(0.1, 0.12, 0.16);
  const bleu = rgb(0x12 / 255, 0x30 / 255, 0x6b / 255);
  const gris = rgb(0.45, 0.48, 0.53);
  const trait = rgb(0.78, 0.8, 0.84);
  const c = l.colonnes;
  const largeur = L - 2 * marge;
  const cols: { titre: string; w: number; droite?: boolean; centre?: boolean }[] = [
    { titre: c.ordre, w: 28, centre: true },
    { titre: c.daty, w: 48, centre: true },
    { titre: c.piece, w: 30, centre: true },
    { titre: c.antony, w: 120 },
    { titre: c.miditra, w: 61, droite: true },
    { titre: c.mivoaka, w: 61, droite: true },
    { titre: c.sisa, w: 61, droite: true },
    { titre: c.fanamarinana, w: 0 },
  ];
  cols[7]!.w = largeur - cols.slice(0, 7).reduce((s, x) => s + x.w, 0);
  const xCol = cols.map((_, i) => marge + cols.slice(0, i).reduce((s, x) => s + x.w, 0));

  const images = new Map<string, PDFImage>();
  for (const [id, png] of signatures) {
    try {
      images.set(id, await doc.embedPng(png));
    } catch {
      /* signature illisible : on garde le nom seul */
    }
  }

  const pages: PDFPage[] = [];
  let page!: PDFPage;
  let y = 0;

  const ecrire = (
    p: PDFPage,
    texte: string,
    x: number,
    yy: number,
    w: number,
    opts: { font?: PDFFont; droite?: boolean; centre?: boolean; couleur?: ReturnType<typeof rgb>; t?: number } = {},
  ) => {
    const font = opts.font ?? normal;
    const t = opts.t ?? taille;
    const s = tronquer(texte, font, t, w - 6);
    const lw = font.widthOfTextAtSize(s, t);
    const xx = opts.droite ? x + w - 3 - lw : opts.centre ? x + (w - lw) / 2 : x + 3;
    p.drawText(s, { x: xx, y: yy, size: t, font, color: opts.couleur ?? encre });
  };

  /** Quadrillage léger d'une ligne, comme le registre papier. */
  const cadre = (yHaut: number, h: number, depuisColonne = 1) => {
    page.drawRectangle({ x: marge, y: yHaut - h, width: largeur, height: h, borderColor: trait, borderWidth: 0.4 });
    for (const x of xCol.slice(depuisColonne)) page.drawLine({ start: { x, y: yHaut }, end: { x, y: yHaut - h }, thickness: 0.4, color: trait });
  };

  const nouvellePage = () => {
    page = doc.addPage([L, H]);
    pages.push(page);
    y = H - marge;
    if (pages.length === 1) {
      ecrire(page, l.titre.toUpperCase(), marge, y - 18, largeur, { font: gras, t: 18, centre: true, couleur: bleu });
      ecrire(page, l.eglise, marge, y - 34, largeur, { font: gras, t: 10, centre: true });
      ecrire(page, l.periode, marge, y - 48, largeur, { t: 9, centre: true, couleur: gris });
      ecrire(page, l.genereLe, L - marge - 160, y - 4, 160, { droite: true, couleur: gris, t: 7 });
      y -= 62;
    }
    page.drawRectangle({ x: marge, y: y - 20, width: largeur, height: 20, color: bleu });
    cols.forEach((col, i) => ecrire(page, col.titre, xCol[i]!, y - 13, col.w, { font: gras, droite: col.droite, centre: col.centre, couleur: rgb(1, 1, 1), t: 7.5 }));
    y -= 20;
  };

  const ligneValeurs = (valeurs: string[], opts: { font?: PDFFont; couleur?: ReturnType<typeof rgb>; fond?: boolean } = {}) => {
    if (opts.fond) page.drawRectangle({ x: marge, y: y - hLigne, width: largeur, height: hLigne, color: rgb(0.96, 0.97, 0.98) });
    cadre(y, hLigne);
    valeurs.forEach((v, k) => {
      const col = cols[k]!;
      if (v) ecrire(page, v, xCol[k]!, y - 11.5, col.w, { droite: col.droite, centre: col.centre, font: opts.font, couleur: opts.couleur });
    });
  };

  const ecrireLignes = (textes: string[], x: number, yHaut: number, couleur?: ReturnType<typeof rgb>) => {
    textes.forEach((ligne, i) => {
      page.drawText(ligne, { x: x + 3, y: yHaut - 11.5 - i * 9, size: taille, font: normal, color: couleur ?? encre });
    });
  };

  nouvellePage();

  const report = soldeReport(lignes);
  if (report !== 0) {
    ligneValeurs(["", "", "", l.report, "", "", montantRegistre(report, l.montants), ""], { font: gras });
    y -= hLigne;
  }

  for (const [i, o] of lignes.entries()) {
    const couleur = o.annuleeAt ? gris : undefined;
    const antony = decouperLignes(antonyTexte(o), normal, taille, cols[3]!.w - 6);
    const img = images.get(o.id);
    const hSig = hLigne - 4;
    const wSig = img ? Math.min(40, (img.width / img.height) * hSig) : 0;
    const fanam = decouperLignes(fanamarinanaTexte(o, l), normal, taille, cols[7]!.w - 6 - (wSig ? wSig + 4 : 0));
    const h = Math.max(hLigne, Math.max(antony.length, fanam.length, 1) * 9 + 8);
    if (y - h < marge + 24) nouvellePage();
    if (i % 2 === 1) page.drawRectangle({ x: marge, y: y - h, width: largeur, height: h, color: rgb(0.96, 0.97, 0.98) });
    cadre(y, h);
    const valeurs = [
      String(i + 1),
      frDate(o.date),
      String(o.numero),
      "",
      montantRegistre(o.type === "E" ? o.montant : 0, l.montants),
      montantRegistre(o.type === "D" ? o.montant : 0, l.montants),
      montantRegistre(o.soldeApres, l.montants),
    ];
    valeurs.forEach((v, k) => {
      const col = cols[k]!;
      if (v) ecrire(page, v, xCol[k]!, y - 11.5, col.w, { droite: col.droite, centre: col.centre, couleur });
    });
    ecrireLignes(antony, xCol[3]!, y, couleur);
    const xf0 = xCol[7]!;
    let xf = xf0;
    if (img) {
      page.drawImage(img, { x: xf + 3, y: y - hSig - 2, width: wSig, height: hSig });
      xf += wSig + 4;
    }
    ecrireLignes(fanam, xf, y, o.annuleeAt ? rgb(0.7, 0.15, 0.15) : couleur);
    if (o.annuleeAt) page.drawLine({ start: { x: marge + 2, y: y - 9 }, end: { x: xf0 - 2, y: y - 9 }, thickness: 0.5, color: gris });
    y -= h;
  }

  // Total, puis les signatures (comme au bas du registre papier).
  const hSignatures = 110;
  if (y - hLigne - hSignatures < marge + 24) nouvellePage();
  page.drawRectangle({ x: marge, y: y - hLigne, width: largeur, height: hLigne, color: rgb(0.92, 0.94, 0.97) });
  cadre(y, hLigne, 4); // « TOTAL » occupe les quatre premières colonnes
  ecrire(page, l.total, xCol[0]!, y - 11.5, cols[0]!.w + cols[1]!.w + cols[2]!.w + cols[3]!.w, { font: gras });
  ecrire(page, montantRegistre(totaux.encaissements, l.montants), xCol[4]!, y - 11.5, cols[4]!.w, { font: gras, droite: true });
  ecrire(page, montantRegistre(totaux.decaissements, l.montants), xCol[5]!, y - 11.5, cols[5]!.w, { font: gras, droite: true });
  ecrire(page, montantRegistre(lignes.at(-1)?.soldeApres ?? soldeReport(lignes), l.montants), xCol[6]!, y - 11.5, cols[6]!.w, { font: gras, droite: true });
  y -= hLigne + 34;

  const wSig = largeur / 4;
  l.signataires.forEach((nom, i) => {
    const x = marge + i * wSig;
    ecrire(page, nom, x, y, wSig, { font: gras, t: 9, centre: true });
    page.drawLine({ start: { x: x + 16, y: y - 62 }, end: { x: x + wSig - 16, y: y - 62 }, thickness: 0.5, color: gris });
  });

  pages.forEach((p, i) => ecrire(p, l.page(i + 1, pages.length), L - marge - 160, marge - 14, 160, { droite: true, couleur: gris, font: gras, t: 8 }));
  return Buffer.from(await doc.save());
}
