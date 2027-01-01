"use client";

import { useFormatter, useTranslations } from "next-intl";
import { formatAriary } from "@/lib/money";
import type { ImpressionTickets } from "../actions";
import { imprimerTickets } from "./imprimer-tickets";

/** Imprime des tickets avec les libellés de la langue courante. */
export function useImpression() {
  const t = useTranslations("billets");
  const format = useFormatter();
  return (d: ImpressionTickets) =>
    imprimerTickets(d, {
      duplicata: t("duplicata"),
      nonPaye: t("nonPayeTicket"),
      responsable: (nom) => t("responsableTicket", { nom }),
      numero: t("numero"),
      nombre: (n) => t("nombreTicket", { n }),
      total: (montant) => t("totalTicket", { montant }),
      consommeLe: (date) => t("imprimeLe", { date }),
      formatPrix: (n) => formatAriary(n),
      formatDate: (iso) => format.dateTime(new Date(`${iso}T12:00:00Z`), { dateStyle: "full", timeZone: "UTC" }),
      formatHeure: (d) => format.dateTime(d, { dateStyle: "short", timeStyle: "short", timeZone: "Indian/Antananarivo" }),
    });
}
