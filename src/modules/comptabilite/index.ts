import "server-only";
import { db } from "@/lib/db";
import { creerComptaService } from "./service";

export const comptaService = creerComptaService(db);
