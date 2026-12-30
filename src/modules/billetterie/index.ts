import "server-only";
import { db } from "@/lib/db";
import { creerBilletterieService } from "./service";

export const billetterieService = creerBilletterieService(db);
