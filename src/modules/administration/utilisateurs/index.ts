import "server-only";
import { db } from "@/lib/db";
import { authService } from "@/modules/auth/session";
import { creerUtilisateursService } from "./service";

export const utilisateursService = creerUtilisateursService(db, authService);

export const baseUrl = () => process.env.APP_URL ?? "http://localhost:3000";
