import "server-only";
import { db } from "@/lib/db";
import { creerJournalService } from "./service";

export const journalService = creerJournalService(db);
