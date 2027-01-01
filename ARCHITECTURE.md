# Architecture

L'organisation du code et les règles transverses sont décrites dans la section 8 du `README.md`.

## Déploiement sur le VPS

- Code : `/opt/fiaram-toamasina`, projet Docker Compose `fiaram-toamasina` (`deploy/docker-compose.vps.yml`, secrets dans `deploy/.env.vps`).
- Services : `app` (Next.js standalone, migrations Prisma au démarrage) et `sauvegarde` (mysqldump quotidien dans le volume `sauvegardes`).
- Base : MySQL partagé de `/opt/databases` (conteneur `databases-mysql-1`), joint par le réseau Docker externe `databases`. Base `fiaram_toamasina`, compte dédié `fiaram`.
- `log_bin_trust_function_creators=1` est activé sur ce MySQL pour que le compte dédié puisse créer les déclencheurs.
- Exposition : Caddy sur l'hôte (`/etc/caddy/Caddyfile`) publie `fiaram.toamasina.softika.mg` vers `127.0.0.1:3210`.
- Derrière le proxy, `req.url` porte l'adresse interne du conteneur : les redirections des routes API sont relatives et `import/origine.ts` contrôle l'origine avec `X-Forwarded-Host` / `Host`.
- Build : le `Dockerfile` fournit une `DATABASE_URL` factice pendant `next build` ; `.dockerignore` exclut `deploy/` et les fichiers `.env*`.
