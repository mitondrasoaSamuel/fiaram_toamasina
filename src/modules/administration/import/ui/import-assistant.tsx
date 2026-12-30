"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertTriangle, CircleX, FileJson, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Confirmation } from "@/components/ui-kit/confirmation";
import { formatAriary } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Remarque, Resume } from "../analyse";
import type { Apercu } from "../service";

type Etat = { fichier: string; texte: string; apercu: Apercu; termine: boolean } | null;

/** Import en deux temps : aperçu (rien n'est écrit), puis import confirmé. */
export function ImportAssistant() {
  const t = useTranslations("import");
  const tErr = useTranslations("errors");
  const router = useRouter();
  const entree = useRef<HTMLInputElement>(null);
  const [etat, setEtat] = useState<Etat>(null);
  const [verses, setVerses] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  const appeler = async (texte: string, etape: "apercu" | "executer") => {
    const res = await fetch(`/api/administration/import?etape=${etape}${etape === "executer" && verses ? "&verses=1" : ""}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: texte,
    });
    const corps = await res.json().catch(() => ({ erreur: "inattendue" }));
    if (!res.ok) throw new Error(corps.erreur ?? "inattendue");
    return corps as Apercu;
  };

  const message = (code: string) => (t.has(`erreurs.${code}` as never) ? t(`erreurs.${code}` as never) : tErr.has(code as never) ? tErr(code as never) : tErr("inattendue"));

  const choisir = (f: File | undefined) => {
    if (!f) return;
    setErreur(null);
    setEtat(null);
    demarrer(async () => {
      try {
        const texte = await f.text();
        setEtat({ fichier: f.name, texte, apercu: await appeler(texte, "apercu"), termine: false });
      } catch (e) {
        setErreur(message((e as Error).message));
      } finally {
        if (entree.current) entree.current.value = "";
      }
    });
  };

  const r = etat?.apercu.resume;
  const rienAImporter =
    !r || r.personnes.nouvelles + r.motifs.nouveaux + r.operations.importees + r.evenements.importes + r.personnes.existantes === 0;

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="bg-muted/60 flex flex-wrap items-center gap-3 rounded-2xl px-5 py-4">
        <span className="bg-card text-muted-foreground grid size-10 shrink-0 place-items-center rounded-lg">
          <FileJson className="size-5" strokeWidth={1.5} />
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <p className="truncate text-sm font-medium">{etat ? etat.fichier : t("choisirTitre")}</p>
          <p className="text-muted-foreground text-xs">{t("choisirAide")}</p>
        </div>
        <input
          ref={entree}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label={t("choisir")}
          onChange={(e) => choisir(e.target.files?.[0])}
        />
        <Button variant={etat ? "outline" : "default"} disabled={enCours} onClick={() => entree.current?.click()} className="w-full sm:w-auto">
          {enCours && !etat ? <Loader2 className="animate-spin" /> : <Upload />}
          {etat ? t("autreFichier") : t("choisir")}
        </Button>
      </div>

      {erreur ? (
        <p role="alert" className="bg-danger-soft text-destructive rounded-lg px-3.5 py-2.5 text-sm">
          {erreur}
        </p>
      ) : null}

      {etat && r ? (
        <>
          {etat.termine ? (
            <p role="status" className="bg-success-soft text-success rounded-lg px-3.5 py-2.5 text-sm font-medium">
              {t("termine")}
            </p>
          ) : (
            <p className="text-muted-foreground text-sm">{t("apercuTexte")}</p>
          )}
          <Resume r={r} />
          <Remarques remarques={etat.apercu.remarques} total={etat.apercu.remarquesTotal} />

          {!etat.termine ? (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {r.evenements.payes > 0 ? (
                <label className="bg-muted/60 flex max-w-xl items-start gap-3 rounded-xl px-3.5 py-3 text-sm">
                  <Switch checked={verses} onCheckedChange={setVerses} className="mt-0.5" />
                  <span>
                    <span className="block font-medium">{t("dejaVerses")}</span>
                    <span className="text-muted-foreground block text-xs">{t("dejaVersesAide", { montant: formatAriary(r.evenements.montantPaye) })}</span>
                  </span>
                </label>
              ) : (
                <span />
              )}
              <Confirmation
                declencheur={
                  <Button disabled={enCours || rienAImporter}>
                    {enCours ? <Loader2 className="animate-spin" /> : null}
                    {t("importer")}
                  </Button>
                }
                titre={t("confirmerTitre")}
                description={t("confirmerTexte", { erreurs: r.erreurs })}
                libelleConfirmer={t("importer")}
                onConfirmer={async () => {
                  try {
                    const apercu = await appeler(etat.texte, "executer");
                    setEtat({ ...etat, apercu, termine: true });
                    toast.success(t("termine"));
                    router.refresh();
                  } catch (e) {
                    toast.error(message((e as Error).message));
                    return false;
                  }
                }}
              />
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function Resume({ r }: { r: Resume }) {
  const t = useTranslations("import");
  const blocs = [
    {
      titre: t("personnes"),
      valeur: t("nouvelles", { n: r.personnes.nouvelles }),
      detail: [r.personnes.existantes ? t("existantes", { n: r.personnes.existantes }) : null, r.sampanaNouveaux ? t("sampanaNouveaux", { n: r.sampanaNouveaux }) : null],
    },
    {
      titre: t("operations"),
      valeur: t("nbOperations", { n: r.operations.importees }),
      detail: [
        `${t("entrees")} ${formatAriary(r.operations.encaissements)}`,
        `${t("sorties")} ${formatAriary(r.operations.decaissements)}`,
        r.operations.annulees ? t("annulees", { n: r.operations.annulees }) : null,
        r.motifs.nouveaux ? t("motifsNouveaux", { n: r.motifs.nouveaux }) : null,
      ],
    },
    {
      titre: t("evenements"),
      valeur: t("nbEvenements", { n: r.evenements.importes }),
      detail: [
        t("nbBillets", { n: r.evenements.billets, attribues: r.evenements.attribues }),
        t("payesConsommes", { payes: r.evenements.payes, consommes: r.evenements.consommes }),
        r.evenements.montantPaye ? formatAriary(r.evenements.montantPaye) : null,
      ],
    },
  ];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {blocs.map((b) => (
        <section key={b.titre} className="bg-muted/60 rounded-2xl px-4 py-3.5">
          <h3 className="text-muted-foreground text-xs">{b.titre}</h3>
          <p className="tabular mt-1 text-lg font-semibold">{b.valeur}</p>
          <ul className="text-muted-foreground tabular mt-1 grid gap-0.5 text-xs">
            {b.detail.filter(Boolean).map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Remarques({ remarques, total }: { remarques: Remarque[]; total: number }) {
  const t = useTranslations("import");
  if (total === 0) return <p className="text-success text-sm">{t("aucuneRemarque")}</p>;
  const erreurs = remarques.filter((x) => x.niveau === "erreur").length;
  return (
    <section>
      <h3 className="mb-2 text-sm font-medium">
        {t("remarques", { erreurs, avertissements: remarques.length - erreurs })}
        {total > remarques.length ? <span className="text-muted-foreground font-normal"> · {t("tronque", { n: remarques.length, total })}</span> : null}
      </h3>
      <ul className="bg-muted/50 divide-background max-h-96 divide-y overflow-y-auto rounded-xl">
        {remarques.map((x, i) => (
          <li key={i} className="flex items-start gap-3 px-3.5 py-2 text-sm">
            {x.niveau === "erreur" ? (
              <CircleX className="text-destructive mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
            ) : (
              <AlertTriangle className="text-warning mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
            )}
            <span className="text-muted-foreground tabular w-28 shrink-0 text-xs leading-5">
              {t(`sections.${x.section}`)}
              {x.ligne ? ` · ${t("ligne", { n: x.ligne })}` : ""}
            </span>
            <span className={cn("min-w-0 flex-1", x.niveau === "erreur" && "text-destructive")}>
              {t.has(`codes.${x.code}` as never) ? t(`codes.${x.code}` as never, x.params as never) : x.code}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
