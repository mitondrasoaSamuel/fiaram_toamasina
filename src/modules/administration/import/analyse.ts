/**
 * Lecture de la sauvegarde JSON du prototype (pur, sans base de données).
 *
 * Format attendu (les variantes courantes sont tolérées) :
 *   ops:    [{ date, type: "in"|"out", amt, why, who, sig, cancel }]
 *   people: [{ name, tel, fiv, and, olo, info, photo }]
 *   motifs: ["libellé", …]
 *   events: [{ name, date?, tickets: [{ n, price, name, tel, and, sam, paid, used }] }]
 *
 * Une ligne en erreur est ignorée, les autres sont importées. Un
 * avertissement signale une donnée corrigée ou complétée.
 */
import { aujourdhui } from "@/lib/dates";
import { MONTANT_MAX, parseAriary } from "@/lib/money";
import { decoderImage, IMAGE_TYPES } from "@/lib/images";
import { normaliserTelephone } from "@/modules/auth/identifiant";

export const IMPORT_TAILLE_MAX = 40 * 1024 * 1024;
const PHOTO_MAX = 600 * 1024;
const SIGNATURE_MAX = 300 * 1024;
const NUMERO_MAX = 20_000;
export const MOTIF_PAR_DEFAUT = "Divers (import)";

export type Section = "fichier" | "people" | "motifs" | "ops" | "events";
export type Remarque = {
  section: Section;
  /** Position dans le tableau du fichier (1 = premier élément). */
  ligne: number | null;
  niveau: "erreur" | "avertissement";
  code: string;
  params?: Record<string, string | number>;
};

export type Contexte = {
  personnes: { id: string; nom: string; telephone: string | null }[];
  motifs: string[];
  sampana: string[];
  evenements: string[];
  nbOperations: number;
  aujourdhui?: string;
};

type Image = { octets: Uint8Array; mime: string };

export type PersonnePlan = {
  cle: string;
  existanteId: string | null;
  nom: string;
  telephone: string | null;
  fivorimbavaka: string | null;
  andraikitra: string | null;
  olomBoahosotra: boolean;
  autresInfos: string | null;
  photo: Image | null;
  sampana: Set<string>;
};

export type OperationPlan = {
  ligne: number;
  date: string;
  type: "E" | "D";
  montant: number;
  motif: string;
  personneCle: string | null;
  signature: { nom: string; image: Uint8Array } | null;
  annulation: string | null;
};

export type BilletPlan = {
  numero: number;
  prix: number;
  personneCle: string | null;
  statut: "DISPONIBLE" | "RESERVE" | "PAYE" | "CONSOMME";
};

export type EvenementPlan = {
  ligne: number;
  libelle: string;
  date: string;
  types: { prix: number; debut: number; fin: number }[];
  billets: BilletPlan[];
};

export type Plan = {
  personnes: PersonnePlan[];
  motifsNouveaux: string[];
  sampanaNouveaux: string[];
  operations: OperationPlan[];
  evenements: EvenementPlan[];
  remarques: Remarque[];
};

export type Resume = {
  personnes: { nouvelles: number; existantes: number };
  motifs: { nouveaux: number };
  sampanaNouveaux: number;
  operations: { importees: number; annulees: number; ignorees: number; encaissements: number; decaissements: number };
  evenements: { importes: number; ignores: number; billets: number; attribues: number; payes: number; consommes: number; montantPaye: number };
  erreurs: number;
  avertissements: number;
};

// ——— Outils de lecture tolérants ———

/** Clé de comparaison insensible à la casse et aux accents (comme la collation MySQL). */
export const cleTexte = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

function texte(v: unknown, max: number): string | null {
  if (typeof v === "number" && Number.isFinite(v)) v = String(v);
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim();
  return s ? s.slice(0, max) : null;
}

function vrai(v: unknown): boolean {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (typeof v === "string") return ["1", "true", "oui", "yes", "eny", "x", "o"].includes(v.trim().toLowerCase());
  return false;
}

function dateValide(a: number, m: number, j: number): string | null {
  const d = new Date(Date.UTC(a, m - 1, j));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== j || a < 1900) return null;
  return d.toISOString().slice(0, 10);
}

/** « 2026-03-12 », « 2026-03-12T08:00:00Z », « 12/03/2026 », horodatage. */
export function lireDate(v: unknown): string | null {
  if (typeof v === "number" && Number.isFinite(v)) return aujourdhui(new Date(v < 1e11 ? v * 1000 : v));
  if (typeof v !== "string") return null;
  const s = v.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return dateValide(+m[1]!, +m[2]!, +m[3]!);
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : aujourdhui(d);
  }
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return dateValide(+m[3]!, +m[2]!, +m[1]!);
  return null;
}

function lireMontant(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? parseAriary(v) : null;
  return n !== null && Number.isInteger(n) && n > 0 && n <= MONTANT_MAX ? n : null;
}

function lireType(v: unknown): "E" | "D" | null {
  const s = typeof v === "string" ? cleTexte(v) : "";
  if (["in", "e", "entree", "encaissement", "miditra", "+"].includes(s)) return "E";
  if (["out", "d", "sortie", "decaissement", "mivoaka", "-"].includes(s)) return "D";
  return null;
}

function lireImage(v: unknown, types: readonly string[], max: number): Image | "invalide" | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string") return "invalide";
  try {
    return decoderImage(v.trim(), types, max);
  } catch {
    return "invalide";
  }
}

const tableau = (v: unknown): unknown[] | null => (Array.isArray(v) ? v : v === undefined || v === null ? [] : null);
const objet = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

// ——— Analyse ———

export function analyser(brut: unknown, ctx: Contexte): Plan {
  const remarques: Remarque[] = [];
  const r = (section: Section, ligne: number | null, niveau: Remarque["niveau"], code: string, params?: Remarque["params"]) =>
    remarques.push({ section, ligne, niveau, code, ...(params ? { params } : {}) });
  const plan: Plan = { personnes: [], motifsNouveaux: [], sampanaNouveaux: [], operations: [], evenements: [], remarques };

  const racine = objet(brut);
  if (!racine) {
    r("fichier", null, "erreur", "fichierInvalide");
    return plan;
  }
  const sections = { people: tableau(racine.people), motifs: tableau(racine.motifs), ops: tableau(racine.ops), events: tableau(racine.events) };
  for (const [nom, v] of Object.entries(sections)) if (v === null) r(nom as Section, null, "erreur", "sectionInvalide");
  if (Object.values(sections).every((v) => !v || v.length === 0)) r("fichier", null, "erreur", "fichierVide");

  const jour = ctx.aujourdhui ?? aujourdhui();

  // ——— Personnes : retrouvées par téléphone, sinon par nom ———
  const parTel = new Map<string, PersonnePlan>();
  const parNom = new Map<string, PersonnePlan>();
  const indexer = (p: PersonnePlan) => {
    if (p.telephone && !parTel.has(p.telephone)) parTel.set(p.telephone, p);
    if (!parNom.has(cleTexte(p.nom))) parNom.set(cleTexte(p.nom), p);
  };
  for (const e of ctx.personnes) {
    indexer({
      cle: `db:${e.id}`,
      existanteId: e.id,
      nom: e.nom,
      telephone: e.telephone,
      fivorimbavaka: null,
      andraikitra: null,
      olomBoahosotra: false,
      autresInfos: null,
      photo: null,
      sampana: new Set(),
    });
  }
  let compteur = 0;
  /** Trouve ou ajoute une personne ; renvoie sa clé. */
  const personne = (d: Omit<PersonnePlan, "cle" | "existanteId" | "sampana"> & { sampana?: string[] }): PersonnePlan => {
    const trouvee = (d.telephone && parTel.get(d.telephone)) || parNom.get(cleTexte(d.nom));
    if (trouvee) {
      for (const s of d.sampana ?? []) trouvee.sampana.add(s);
      if (!trouvee.existanteId) {
        trouvee.telephone ??= d.telephone;
        trouvee.andraikitra ??= d.andraikitra;
        trouvee.fivorimbavaka ??= d.fivorimbavaka;
      }
      if (!plan.personnes.includes(trouvee)) plan.personnes.push(trouvee);
      return trouvee;
    }
    const p: PersonnePlan = { ...d, cle: `n:${++compteur}`, existanteId: null, sampana: new Set(d.sampana ?? []) };
    plan.personnes.push(p);
    indexer(p);
    return p;
  };
  const telephone = (v: unknown, section: Section, ligne: number) => {
    const t = texte(v, 30);
    if (!t) return null;
    const n = normaliserTelephone(t);
    if (!n) r(section, ligne, "avertissement", "telephoneIgnore", { valeur: t });
    return n;
  };

  // Sampana : libellés existants (casse/accents ignorés) ou créés.
  const sampanaConnus = new Map(ctx.sampana.map((s) => [cleTexte(s), s]));
  const lireSampana = (v: unknown): string[] => {
    const liste = Array.isArray(v) ? v : typeof v === "string" ? v.split(/[,;/]/) : [];
    const res: string[] = [];
    for (const x of liste) {
      const s = texte(x, 80);
      if (!s) continue;
      const k = cleTexte(s);
      if (!sampanaConnus.has(k)) {
        sampanaConnus.set(k, s);
        plan.sampanaNouveaux.push(s);
      }
      res.push(sampanaConnus.get(k)!);
    }
    return res;
  };

  (sections.people ?? []).forEach((v, i) => {
    const ligne = i + 1;
    const o = objet(v);
    const nom = texte(o?.name ?? o?.nom, 160);
    if (!o || !nom || nom.length < 2) return void r("people", ligne, "erreur", "nomManquant");
    let photo = lireImage(o.photo, IMAGE_TYPES, PHOTO_MAX);
    if (photo === "invalide") {
      r("people", ligne, "avertissement", "photoIgnoree", { nom });
      photo = null;
    }
    const p = personne({
      nom,
      telephone: telephone(o.tel ?? o.telephone, "people", ligne),
      fivorimbavaka: texte(o.fiv, 120),
      andraikitra: texte(o.and, 120),
      olomBoahosotra: vrai(o.olo),
      autresInfos: texte(o.info, 2000),
      photo,
      sampana: lireSampana(o.sam),
    });
    if (!p.existanteId) {
      // Une seconde fiche du même nom dans le fichier complète la première.
      p.photo ??= photo;
      p.olomBoahosotra ||= vrai(o.olo);
      p.autresInfos ??= texte(o.info, 2000);
    }
  });

  // ——— Antony ———
  const motifsConnus = new Map(ctx.motifs.map((m) => [cleTexte(m), m]));
  const motif = (libelle: string) => {
    const k = cleTexte(libelle);
    if (!motifsConnus.has(k)) {
      motifsConnus.set(k, libelle);
      plan.motifsNouveaux.push(libelle);
    }
    return motifsConnus.get(k)!;
  };
  (sections.motifs ?? []).forEach((v, i) => {
    const o = objet(v);
    const libelle = texte(o ? (o.name ?? o.libelle ?? o.label) : v, 160);
    if (!libelle) return void r("motifs", i + 1, "erreur", "motifVide");
    motif(libelle);
  });

  // ——— Opérations de caisse ———
  const ops = sections.ops ?? [];
  if (ops.length > 0 && ctx.nbOperations > 0) {
    r("ops", null, "erreur", "caisseNonVide", { n: ctx.nbOperations });
  } else {
    ops.forEach((v, i) => {
      const ligne = i + 1;
      const o = objet(v);
      if (!o) return void r("ops", ligne, "erreur", "ligneInvalide");
      const date = lireDate(o.date);
      const type = lireType(o.type);
      const montant = lireMontant(o.amt ?? o.montant);
      if (!date) return void r("ops", ligne, "erreur", "dateInvalide", { valeur: String(o.date ?? "") });
      if (date > jour) return void r("ops", ligne, "erreur", "dateFuture", { valeur: date });
      if (!type) return void r("ops", ligne, "erreur", "typeInvalide", { valeur: String(o.type ?? "") });
      if (!montant) return void r("ops", ligne, "erreur", "montantInvalide", { valeur: String(o.amt ?? "") });

      let libelle = texte(o.why ?? o.motif, 160);
      if (!libelle) {
        r("ops", ligne, "avertissement", "motifParDefaut", { motif: MOTIF_PAR_DEFAUT });
        libelle = MOTIF_PAR_DEFAUT;
      }
      const sigObj = objet(o.sig);
      const qui = texte(o.who ?? sigObj?.name ?? sigObj?.nom, 160);
      const p = qui ? personne({ nom: qui, telephone: null, fivorimbavaka: null, andraikitra: null, olomBoahosotra: false, autresInfos: null, photo: null }) : null;

      let signature: OperationPlan["signature"] = null;
      const img = lireImage(sigObj ? (sigObj.img ?? sigObj.image ?? sigObj.data) : o.sig, ["image/png"], SIGNATURE_MAX);
      if (img === "invalide") r("ops", ligne, "avertissement", "signatureIgnoree");
      else if (img) signature = { nom: qui ?? "—", image: img.octets };
      if (type === "D" && !signature && img !== "invalide") r("ops", ligne, "avertissement", "sortieSansSignature");

      let annulation: string | null = null;
      const c = o.cancel;
      const cObj = objet(c);
      if (cObj) annulation = texte(cObj.reason ?? cObj.why ?? cObj.motif, 300) ?? "—";
      else if (typeof c === "string" && c.trim() && !["0", "false", "non", "no"].includes(c.trim().toLowerCase())) annulation = vrai(c) ? "—" : c.trim().slice(0, 300);
      else if (vrai(c)) annulation = "—";

      plan.operations.push({ ligne, date, type, montant, motif: motif(libelle), personneCle: p?.cle ?? null, signature, annulation });
    });
    // Ordre chronologique stable : les numéros suivront les dates.
    plan.operations.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.ligne - b.ligne));
    let solde = 0;
    let signale = false;
    for (const o of plan.operations) {
      if (o.annulation) continue;
      solde += o.type === "E" ? o.montant : -o.montant;
      if (solde < 0 && !signale) {
        r("ops", o.ligne, "avertissement", "soldeNegatif", { date: o.date });
        signale = true;
      }
    }
  }

  // ——— Événements et billets ———
  const evenementsConnus = new Set(ctx.evenements.map(cleTexte));
  (sections.events ?? []).forEach((v, i) => {
    const ligne = i + 1;
    const o = objet(v);
    const libelle = texte(o?.name ?? o?.libelle, 160);
    if (!o || !libelle || libelle.length < 2) return void r("events", ligne, "erreur", "evenementSansNom");
    if (evenementsConnus.has(cleTexte(libelle))) return void r("events", ligne, "erreur", "evenementExiste", { nom: libelle });
    evenementsConnus.add(cleTexte(libelle));

    let date = lireDate(o.date ?? o.daty);
    if (!date) {
      date = jour;
      r("events", ligne, "avertissement", "evenementSansDate", { nom: libelle });
    }
    const tickets = tableau(o.tickets);
    if (!tickets || tickets.length === 0) return void r("events", ligne, "erreur", "evenementSansBillets", { nom: libelle });

    const parNumero = new Map<number, Record<string, unknown>>();
    let rejetes = 0;
    for (const t of tickets) {
      const to = objet(t);
      const n = typeof to?.n === "string" ? Number(to.n) : to?.n;
      if (!to || typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > NUMERO_MAX || parNumero.has(n) || !lireMontant(to.price ?? to.prix)) {
        rejetes++;
        continue;
      }
      parNumero.set(n, to);
    }
    if (rejetes) r("events", ligne, "avertissement", "billetsRejetes", { nom: libelle, n: rejetes });
    if (parNumero.size === 0) return void r("events", ligne, "erreur", "evenementSansBillets", { nom: libelle });

    // Numérotation continue de 1 au plus grand numéro : un numéro absent
    // devient un billet disponible au prix du billet qui le précède.
    const max = Math.max(...parNumero.keys());
    const prixDe: number[] = [];
    let prixCourant = lireMontant([...parNumero.entries()].sort((a, b) => a[0] - b[0])[0]![1].price ?? 0)!;
    let manquants = 0;
    for (let n = 1; n <= max; n++) {
      const t = parNumero.get(n);
      if (t) prixCourant = lireMontant(t.price ?? t.prix)!;
      else manquants++;
      prixDe[n] = prixCourant;
    }
    if (manquants) r("events", ligne, "avertissement", "numerosManquants", { nom: libelle, n: manquants });

    const types: EvenementPlan["types"] = [];
    for (let n = 1; n <= max; n++) {
      const dernier = types.at(-1);
      if (dernier && dernier.prix === prixDe[n]) dernier.fin = n;
      else types.push({ prix: prixDe[n]!, debut: n, fin: n });
    }

    let sansNom = 0;
    let consommesNonPayes = 0;
    const billets: BilletPlan[] = [];
    for (let n = 1; n <= max; n++) {
      const t = parNumero.get(n);
      const nom = t ? texte(t.name ?? t.nom, 160) : null;
      const paye = t ? vrai(t.paid) : false;
      const utilise = t ? vrai(t.used) : false;
      if (!t || !nom) {
        if (t && (paye || utilise)) sansNom++;
        billets.push({ numero: n, prix: prixDe[n]!, personneCle: null, statut: "DISPONIBLE" });
        continue;
      }
      if (utilise && !paye) consommesNonPayes++;
      const p = personne({
        nom,
        telephone: telephone(t.tel, "events", ligne),
        fivorimbavaka: null,
        andraikitra: texte(t.and, 120),
        olomBoahosotra: false,
        autresInfos: null,
        photo: null,
        sampana: lireSampana(t.sam),
      });
      billets.push({ numero: n, prix: prixDe[n]!, personneCle: p.cle, statut: utilise ? "CONSOMME" : paye ? "PAYE" : "RESERVE" });
    }
    if (sansNom) r("events", ligne, "avertissement", "billetsPayesSansNom", { nom: libelle, n: sansNom });
    if (consommesNonPayes) r("events", ligne, "avertissement", "consommesNonPayes", { nom: libelle, n: consommesNonPayes });

    plan.evenements.push({ ligne, libelle, date, types, billets });
  });

  return plan;
}

export function resumer(plan: Plan): Resume {
  const ops = plan.operations;
  const billets = plan.evenements.flatMap((e) => e.billets);
  const payes = billets.filter((b) => b.statut === "PAYE" || b.statut === "CONSOMME");
  const actives = ops.filter((o) => !o.annulation);
  return {
    personnes: {
      nouvelles: plan.personnes.filter((p) => !p.existanteId).length,
      existantes: plan.personnes.filter((p) => p.existanteId).length,
    },
    motifs: { nouveaux: plan.motifsNouveaux.length },
    sampanaNouveaux: plan.sampanaNouveaux.length,
    operations: {
      importees: ops.length,
      annulees: ops.length - actives.length,
      ignorees: plan.remarques.filter((r) => r.section === "ops" && r.niveau === "erreur" && r.ligne !== null).length,
      encaissements: actives.filter((o) => o.type === "E").reduce((s, o) => s + o.montant, 0),
      decaissements: actives.filter((o) => o.type === "D").reduce((s, o) => s + o.montant, 0),
    },
    evenements: {
      importes: plan.evenements.length,
      ignores: plan.remarques.filter((r) => r.section === "events" && r.niveau === "erreur").length,
      billets: billets.length,
      attribues: billets.filter((b) => b.statut !== "DISPONIBLE").length,
      payes: payes.length,
      consommes: billets.filter((b) => b.statut === "CONSOMME").length,
      montantPaye: payes.reduce((s, b) => s + b.prix, 0),
    },
    erreurs: plan.remarques.filter((r) => r.niveau === "erreur").length,
    avertissements: plan.remarques.filter((r) => r.niveau === "avertissement").length,
  };
}
