import "server-only";
import { db } from "@/lib/db";
import { creerPersonnesService } from "./service";

export const personnesService = creerPersonnesService(db);
