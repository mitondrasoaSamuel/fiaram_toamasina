import { describe, expect, it } from "vitest";
import { htmlTickets, type LibellesTicket } from "./imprimer-tickets";

const libelles: LibellesTicket = {
  duplicata: "DUPLICATA",
  nonPaye: "NON PAYÉ",
  responsable: (nom) => `Responsable : ${nom}`,
  nombre: (n) => (n === 1 ? "1 billet" : `${n} billets`),
  total: (montant) => `Total : ${montant}`,
  consommeLe: (date) => `Consommé le ${date}`,
  formatPrix: (n) => `${n} Ar`,
  formatDate: () => "jeudi 31 décembre 2026",
  formatHeure: () => "01/01/2027 20:00",
};

const ticket = (numero: number) => ({
  billetId: `b${numero}`,
  evenement: "Asa fifankatiavana",
  date: "2026-12-31",
  personne: "Rhy Damasy",
  responsable: null,
  nonPaye: false,
  duplicata: false,
  numero,
  type: "VIP",
  prix: 20000,
  consommeAt: new Date("2027-01-01T17:00:00.000Z"),
});

describe("htmlTickets", () => {
  it("prints the number of tickets bought, without listing ticket numbers", () => {
    const html = htmlTickets(
      { tickets: [ticket(1), ticket(2), ticket(3), ticket(10)], marque: { nom: "FJKM", sousTitre: null, pied: null } },
      libelles,
    );
    expect(html).toContain("4 billets");
    expect(html).not.toContain("1 · 2 · 3 · 10");
    expect(html).not.toMatch(/>\s*1\s*</);
  });
});
