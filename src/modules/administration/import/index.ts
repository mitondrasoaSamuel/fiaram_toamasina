import "server-only";
import { db } from "@/lib/db";
import { creerImportService } from "./service";

export const importService = creerImportService(db);
