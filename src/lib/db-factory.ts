import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@/generated/prisma/client";

/** Construit un client Prisma pour MySQL (via l'adaptateur mariadb). */
export function createPrismaClient(url = process.env.DATABASE_URL) {
  if (!url) throw new Error("DATABASE_URL manquant");
  const u = new URL(url);
  const adapter = new PrismaMariaDb({
    host: u.hostname,
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace(/^\//, ""),
    connectionLimit: Number(u.searchParams.get("connection_limit") ?? 10),
    // Les DATETIME sont stockés en UTC.
    timezone: "Z",
    // MySQL 8 avec caching_sha2_password sans TLS en local.
    allowPublicKeyRetrieval: true,
  });
  return new PrismaClient({ adapter });
}

/** Client de transaction (ou client complet) accepté par les repositories. */
export type Db = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends"
>;
