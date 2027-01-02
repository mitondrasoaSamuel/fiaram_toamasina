import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { decouperLignes, genererPdf, genererXlsx, montantRegistre, type Libelles, type LigneExport } from "./export";

const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const l: Libelles = {
  titre: "Bokim-bola",
  eglise: "FJKM Fiaram Toamasina",
  periode: "Du 1 janvier 2026 au 31 janvier 2026",
  genereLe: "28/12/2026",
  colonnes: { ordre: "Ordre", daty: "Daty", piece: "Pièce", antony: "Antony", miditra: "Vola miditra", mivoaka: "Vola mivoaka", sisa: "Vola sisa", fanamarinana: "Fanamarinana" },
  montants: "decimales",
  report: "Vola sisa teo aloha",
  total: "TOTAL",
  annulee: "ANNULÉE",
  signataires: ["Mpanamarina", "Mpiandraikitra", "Mpitam-bola", "Mpitan-tsoratra"],
  page: (n, t) => `Page ${n} sur ${t}`,
};

const ligne = (i: number, v: Partial<LigneExport> = {}): LigneExport => ({
  id: `op${i}`,
  numero: i,
  date: new Date("2026-01-05T00:00:00Z"),
  type: "E",
  montant: 1000,
  soldeApres: 1000 * i,
  motif: { libelle: "Rakitra alahady — fanomezana" },
  personne: { nom: "Rasoanirina Hélène" },
  fanamarinana: null,
  annuleeAt: null,
  motifAnnulation: null,
  signature: null,
  ...v,
});

describe("exports", () => {
  it("Excel : colonnes du registre, montants, ligne annulée barrée, total et signataires", async () => {
    const lignes = [ligne(1, { soldeApres: 6000 }), ligne(2, { type: "D", montant: 400, soldeApres: 5600, signature: { nomSignataire: "Rabe" } }), ligne(3, { annuleeAt: new Date(), motifAnnulation: "Doublon", soldeApres: 5600 })];
    const buf = await genererXlsx(lignes, { encaissements: 1000, decaissements: 400 }, l);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as never);
    const ws = wb.worksheets[0]!;
    expect(ws.getRow(4).values).toEqual([undefined, "Ordre", "Daty", "Pièce", "Antony", "Vola miditra", "Vola mivoaka", "Vola sisa", "Fanamarinana"]);
    // Report du solde antérieur, puis la première opération.
    expect([ws.getRow(5).getCell(4).value, ws.getRow(5).getCell(7).value]).toEqual(["Vola sisa teo aloha", 5000]);
    expect([ws.getRow(6).getCell(1).value, ws.getRow(6).getCell(4).value, ws.getRow(6).getCell(5).value]).toEqual([1, "Rakitra alahady — fanomezana — Rasoanirina Hélène", 1000]);
    expect(ws.getRow(6).getCell(5).numFmt).toBe("#,##0.00");
    expect([ws.getRow(7).getCell(6).value, ws.getRow(7).getCell(8).value]).toEqual([400, "Rabe"]);
    expect(ws.getRow(8).font?.strike).toBe(true);
    expect(ws.getRow(8).getCell(8).value).toBe("ANNULÉE : Doublon");
    expect([ws.getRow(9).getCell(4).value, ws.getRow(9).getCell(7).value]).toEqual(["TOTAL", 5600]);
    expect(ws.getRow(12).getCell(2).value).toBe("Mpanamarina");

    // Montants en ariary, au choix
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.load((await genererXlsx(lignes, { encaissements: 1000, decaissements: 400 }, { ...l, montants: "ariary" })) as never);
    expect(wb2.worksheets[0]!.getRow(6).getCell(5).numFmt).toBe('#,##0 "Ar"');
  });

  it("montant au format du registre", () => {
    expect(montantRegistre(46100)).toBe("46 100,00");
    expect(montantRegistre(0)).toBe("0,00");
    expect(montantRegistre(150000, "ariary")).toBe("150 000 Ar");
  });

  it("PDF : plusieurs pages, accents, signature intégrée", async () => {
    const lignes = Array.from({ length: 110 }, (_, i) => ligne(i + 1, i === 3 ? { type: "D", signature: { nomSignataire: "Rabe" } } : {}));
    const buf = await genererPdf(lignes, { encaissements: 59000, decaissements: 1000 }, new Map([["op4", Buffer.from(PNG, "base64")]]), l);
    const doc = await PDFDocument.load(buf);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(3);
    expect(doc.getTitle()).toContain("Bokim-bola");
  });

  it("PDF : un caractère hors WinAnsi ne fait pas échouer l'export", async () => {
    const buf = await genererPdf([ligne(1, { motif: { libelle: "Fanatitra ✝ 🙏" } })], { encaissements: 1000, decaissements: 0 }, new Map(), l);
    expect(buf.byteLength).toBeGreaterThan(500);
  });

  it("PDF: long justification text wraps instead of being cut", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const texte = "Rhy Sam — Azo alaina ny vola rehetra amin'ny fanamarinana lava";
    const lignes = decouperLignes(texte, font, 7.5, 70);
    expect(lignes.length).toBeGreaterThan(1);
    expect(lignes.join(" ")).toBe(texte);
    expect(lignes.every((x) => !x.includes("…"))).toBe(true);
  });
});
