import type { ImpressionTickets } from "../actions";

export type LibellesTicket = {
  duplicata: string;
  nonPaye: string;
  responsable: (nom: string) => string;
  numero: string;
  nombre: (n: number) => string;
  total: (montant: string) => string;
  consommeLe: (date: string) => string;
  formatPrix: (n: number) => string;
  formatDate: (iso: string) => string;
  formatHeure: (d: Date) => string;
};

const echapper = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

type Ticket = ImpressionTickets["tickets"][number];

/** Les billets d'une même personne, dans la même situation, tiennent sur un seul ticket. */
function regrouper(tickets: Ticket[]): Ticket[][] {
  const groupes = new Map<string, Ticket[]>();
  for (const t of tickets) {
    const cle = JSON.stringify([t.evenement, t.date, t.personne, t.responsable, t.nonPaye, t.duplicata]);
    groupes.set(cle, [...(groupes.get(cle) ?? []), t]);
  }
  return [...groupes.values()];
}

function corpsBillets(groupe: Ticket[], l: LibellesTicket) {
  const t = groupe[0]!;
  const type = (x: Ticket) => `${x.type ? `${echapper(x.type)} · ` : ""}${echapper(l.formatPrix(x.prix))}`;
  if (groupe.length === 1) {
    return `<p class="numero"><span>${echapper(l.numero)}</span>${t.numero}</p>
  <p class="type">${type(t)}</p>`;
  }
  const parType = new Map<string, number>();
  for (const x of groupe) parType.set(type(x), (parType.get(type(x)) ?? 0) + 1);
  return `<p class="numero plusieurs"><span>${echapper(l.nombre(groupe.length))}</span>${echapper(l.numero)} ${groupe.map((x) => x.numero).join(" · ")}</p>
  ${[...parType].map(([libelle, n]) => `<p class="type">${n} × ${libelle}</p>`).join("")}
  <p class="total">${echapper(l.total(l.formatPrix(groupe.reduce((s, x) => s + x.prix, 0))))}</p>`;
}

/** HTML d'impression : un ticket de 80 mm au plus, centré sur le papier, coupé entre chaque. */
export function htmlTickets({ tickets, marque }: ImpressionTickets, l: LibellesTicket): string {
  const corps = regrouper(tickets)
    .map((groupe) => {
      const t = groupe[0]!;
      return `
<section class="ticket">
  ${t.duplicata ? `<p class="duplicata">${echapper(l.duplicata)}</p>` : ""}
  <p class="evenement">${echapper(t.evenement)}</p>
  <p class="petit">${echapper(l.formatDate(t.date))}</p>
  ${corpsBillets(groupe, l)}
  <p class="personne">${echapper(t.personne)}</p>
  ${t.responsable ? `<p class="petit">${echapper(l.responsable(t.responsable))}</p>` : ""}
  ${t.nonPaye ? `<p class="non-paye">${echapper(l.nonPaye)} · ${echapper(l.formatPrix(groupe.reduce((s, x) => s + x.prix, 0)))}</p>` : ""}
  <p class="petit">${echapper(l.consommeLe(l.formatHeure(new Date(t.consommeAt))))}</p>
  <footer>
    <p class="eglise">${echapper(marque.nom)}</p>
    ${marque.sousTitre ? `<p class="petit">${echapper(marque.sousTitre)}</p>` : ""}
    ${marque.pied ? `<p class="petit">${echapper(marque.pied)}</p>` : ""}
  </footer>
</section>`;
    })
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Tickets</title><style>
@page { margin: 0; }
* { box-sizing: border-box; margin: 0; }
body { font-family: system-ui, "Segoe UI", Arial, sans-serif; color: #000; overflow-wrap: anywhere; }
.ticket { width: 100%; max-width: 80mm; margin: 0 auto; padding: 5mm 5mm 7mm; text-align: center; break-after: page; page-break-after: always; }
.ticket:last-child { break-after: auto; page-break-after: auto; }
.eglise { font-size: 12pt; font-weight: 700; }
.evenement { font-size: 13pt; font-weight: 700; margin-top: 1mm; }
.petit { font-size: 9pt; margin-top: 0.8mm; }
.numero { font-size: 30pt; font-weight: 800; margin: 3mm 0 1mm; font-variant-numeric: tabular-nums; }
.numero span { display: block; font-size: 9pt; font-weight: 400; }
.numero.plusieurs { font-size: 18pt; }
.type { font-size: 11pt; }
.total { font-size: 12pt; font-weight: 700; margin-top: 1mm; }
.personne { font-size: 12pt; font-weight: 600; margin-top: 2mm; }
.non-paye { border: 2px dashed #000; font-size: 11pt; font-weight: 800; padding: 1mm; margin-top: 2mm; }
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
  doc.write(htmlTickets(donnees, l));
  doc.close();
  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 60_000);
  }, 50);
}
