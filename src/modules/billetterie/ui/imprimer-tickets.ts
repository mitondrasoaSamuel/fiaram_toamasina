import type { ImpressionTickets } from "../actions";

export type LibellesTicket = {
  duplicata: string;
  numero: string;
  consommeLe: (date: string) => string;
  formatPrix: (n: number) => string;
  formatDate: (iso: string) => string;
  formatHeure: (d: Date) => string;
};

const echapper = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** HTML d'impression : un ticket de 80 mm de large par billet, coupé entre chaque. */
export function htmlTickets({ tickets, marque }: ImpressionTickets, l: LibellesTicket, origine: string): string {
  const corps = tickets
    .map(
      (t) => `
<section class="ticket">
  ${t.duplicata ? `<p class="duplicata">${echapper(l.duplicata)}</p>` : ""}
  <header>
    ${marque.logo ? `<img src="${origine}/api/fichiers/logo" alt="" />` : ""}
    <p class="eglise">${echapper(marque.nom)}</p>
    ${marque.sousTitre ? `<p class="petit">${echapper(marque.sousTitre)}</p>` : ""}
  </header>
  <p class="evenement">${echapper(t.evenement)}</p>
  <p class="petit">${echapper(l.formatDate(t.date))}</p>
  <p class="numero"><span>${echapper(l.numero)}</span>${t.numero}</p>
  <p class="type">${t.type ? `${echapper(t.type)} · ` : ""}${echapper(l.formatPrix(t.prix))}</p>
  <p class="personne">${echapper(t.personne)}</p>
  <p class="petit">${echapper(l.consommeLe(l.formatHeure(new Date(t.consommeAt))))}</p>
  ${marque.pied ? `<footer>${echapper(marque.pied)}</footer>` : ""}
</section>`,
    )
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Tickets</title><style>
@page { size: 80mm auto; margin: 0; }
* { box-sizing: border-box; margin: 0; }
body { font-family: system-ui, "Segoe UI", Arial, sans-serif; color: #000; width: 80mm; }
.ticket { width: 80mm; padding: 5mm 5mm 7mm; text-align: center; break-after: page; page-break-after: always; }
.ticket:last-child { break-after: auto; page-break-after: auto; }
header { padding-bottom: 3mm; margin-bottom: 3mm; border-bottom: 1px dashed #000; }
img { max-height: 14mm; max-width: 40mm; margin-bottom: 1.5mm; }
.eglise { font-size: 12pt; font-weight: 700; }
.evenement { font-size: 13pt; font-weight: 700; margin-top: 1mm; }
.petit { font-size: 9pt; margin-top: 0.8mm; }
.numero { font-size: 30pt; font-weight: 800; margin: 3mm 0 1mm; font-variant-numeric: tabular-nums; }
.numero span { display: block; font-size: 9pt; font-weight: 400; }
.type { font-size: 11pt; }
.personne { font-size: 12pt; font-weight: 600; margin-top: 2mm; }
.duplicata { border: 2px solid #000; font-size: 14pt; font-weight: 800; letter-spacing: 2px; padding: 1mm; margin-bottom: 3mm; }
footer { border-top: 1px dashed #000; margin-top: 3mm; padding-top: 2mm; font-size: 9pt; }
</style></head><body>${corps}</body></html>`;
}

/** Imprime via un iframe caché (pas de fenêtre surgissante à autoriser). */
export function imprimerTickets(donnees: ImpressionTickets, l: LibellesTicket) {
  if (donnees.tickets.length === 0) return;
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument!;
  doc.open();
  doc.write(htmlTickets(donnees, l, window.location.origin));
  doc.close();
  const lancer = () => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 60_000);
  };
  const images = Array.from(doc.images);
  if (images.every((i) => i.complete)) setTimeout(lancer, 50);
  else Promise.all(images.map((i) => new Promise((r) => ((i.onload = r), (i.onerror = r))))).then(lancer);
}
