#!/usr/bin/env bash
# Mise à jour sur le VPS : récupère le code, reconstruit l'image, relance.
# Les migrations de la base s'appliquent automatiquement au démarrage du conteneur.
# Usage (dans le dossier du projet sur le serveur) : bash deploy/deployer.sh
set -euo pipefail
cd "$(dirname "$0")/.."
test -f deploy/.env.vps || { echo "deploy/.env.vps manquant (copier deploy/.env.vps.example)"; exit 1; }
git pull --ff-only
docker compose -f deploy/docker-compose.vps.yml --env-file deploy/.env.vps up -d --build
docker image prune -f >/dev/null
docker compose -f deploy/docker-compose.vps.yml --env-file deploy/.env.vps ps
