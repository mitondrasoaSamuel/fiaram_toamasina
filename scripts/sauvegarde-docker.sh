#!/bin/bash
# Service « sauvegarde » de docker-compose.yml (image mysql:8.4) :
# une sauvegarde complète toutes les SAUVEGARDE_INTERVALLE secondes (défaut : 24 h),
# en gardant les SAUVEGARDE_GARDER plus récentes (défaut : 30).
set -uo pipefail
INTERVALLE="${SAUVEGARDE_INTERVALLE:-86400}"
GARDER="${SAUVEGARDE_GARDER:-30}"
DOSSIER=/sauvegardes
mkdir -p "$DOSSIER"

# Laisser MySQL démarrer.
until mysqladmin ping -h "${MYSQL_HOST:-db}" -u "${MYSQL_USER:-root}" --silent; do sleep 5; done

while true; do
  nom="${MYSQL_DATABASE}_$(date +%Y-%m-%d_%H%M).sql.gz"
  if mysqldump -h "${MYSQL_HOST:-db}" -u "${MYSQL_USER:-root}" --single-transaction --triggers --hex-blob \
       --default-character-set=utf8mb4 --no-tablespaces --set-gtid-purged=OFF "$MYSQL_DATABASE" \
       | gzip -9 > "$DOSSIER/$nom.partiel"; then
    mv "$DOSSIER/$nom.partiel" "$DOSSIER/$nom"
    echo "$(date '+%F %T') sauvegarde créée : $nom"
  else
    rm -f "$DOSSIER/$nom.partiel"
    echo "$(date '+%F %T') ÉCHEC de la sauvegarde" >&2
  fi
  # Rotation
  ls -1t "$DOSSIER"/*.sql.gz 2>/dev/null | tail -n +$((GARDER + 1)) | xargs -r rm -f
  sleep "$INTERVALLE"
done
