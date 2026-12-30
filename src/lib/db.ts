import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { createPrismaClient } from "./db-factory";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** Client Prisma unique par processus (réutilisé au rechargement à chaud). */
export const db: PrismaClient = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export type { Db } from "./db-factory";
