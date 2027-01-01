import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const racine = path.dirname(fileURLToPath(import.meta.url));
const projet = path.resolve(racine, "..");
const mode = process.argv[2] === "dev" ? "dev" : "start";
const portPublic = process.env.PORT || "3000";
const portNext = process.env.NEXT_PORT || String(Number(portPublic) + 1);

const envNext = {
  ...process.env,
  PORT: portNext,
  HOSTNAME: "127.0.0.1",
  NEXT_PORT: portNext,
  PASSERELLE_URL: `http://127.0.0.1:${portPublic}`,
};

const envPasserelle = {
  ...process.env,
  PORT: portPublic,
  NEXT_PORT: portNext,
};

function lancerNext() {
  if (mode === "dev") {
    const bin = path.join(projet, "node_modules", "next", "dist", "bin", "next");
    return spawn(process.execPath, [bin, "dev", "--port", portNext, "--hostname", "127.0.0.1"], {
      cwd: projet,
      env: envNext,
      stdio: "inherit",
    });
  }
  const dossierStandalone = path.join(projet, ".next", "standalone");
  const cwd = existsSync(path.join(projet, "server.js")) ? projet : dossierStandalone;
  return spawn(process.execPath, ["server.js"], { cwd, env: envNext, stdio: "inherit" });
}

const enfants = [
  lancerNext(),
  spawn(process.execPath, [path.join(racine, "temps-reel", "passerelle.mjs")], {
    cwd: projet,
    env: envPasserelle,
    stdio: "inherit",
  }),
];

let arret = false;

function arreter(code = 0) {
  if (arret) return;
  arret = true;
  for (const enfant of enfants) {
    if (!enfant.killed) enfant.kill("SIGTERM");
  }
  process.exit(code);
}

for (const enfant of enfants) {
  enfant.on("exit", (code, signal) => {
    if (signal) return;
    arreter(code ?? 1);
  });
}

process.on("SIGINT", () => arreter(0));
process.on("SIGTERM", () => arreter(0));
