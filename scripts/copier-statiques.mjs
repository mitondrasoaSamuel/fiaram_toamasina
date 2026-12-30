// Le build « standalone » n'inclut pas public/ ni .next/static : on les copie.
import { cpSync, existsSync } from "node:fs";

cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
if (existsSync("public")) cpSync("public", ".next/standalone/public", { recursive: true });
console.info("Fichiers statiques copiés dans .next/standalone");
