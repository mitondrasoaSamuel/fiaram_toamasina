#!/usr/bin/env bash
# Mise à jour sur le VPS : récupère le code, reconstruit l'image, relance.
# Les migrations de la base s'appliquent automatiquement au démarrage du conteneur.
# Usage (dans le dossier du projet sur le serveur) : bash deploy/deployer.sh
set -euo pipefail
cd "$(dirname "$0")/.."
test -f deploy/.env.vps || { echo "deploy/.env.vps manquant (copier deploy/.env.vps.example)"; exit 1; }
git pull --ff-only

# Sur le VPS, Docker n'est accessible qu'avec sudo.
DOCKER=(docker)
docker info >/dev/null 2>&1 || DOCKER=(sudo docker)
COMPOSE=("${DOCKER[@]}" compose -f deploy/docker-compose.vps.yml --env-file deploy/.env.vps)

"${COMPOSE[@]}" up -d --build
"${DOCKER[@]}" image prune -f >/dev/null
"${COMPOSE[@]}" ps
