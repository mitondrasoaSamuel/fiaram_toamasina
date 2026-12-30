import "dotenv/config";

// Les tests utilisent TOUJOURS la base de test.
if (!process.env.DATABASE_URL_TEST) throw new Error("DATABASE_URL_TEST manquant");
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
