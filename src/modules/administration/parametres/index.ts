import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { creerParametresService } from "./service";

export const parametresService = creerParametresService(db);

/** Identité de l'église, lue une fois par requête. */
export const lireMarque = cache(() => parametresService.marque());
