# Architecture

L'organisation du code et les règles transverses sont décrites dans la section 8 du `README.md`.

## Déploiement sur le VPS

- Code : `/opt/fiaram-toamasina`, projet Docker Compose `fiaram-toamasina` (`deploy/docker-compose.vps.yml`, secrets dans `deploy/.env.vps`).
- Services : `app` (Next.js standalone derrière une passerelle WebSocket, migrations Prisma au démarrage) et `sauvegarde` (mysqldump quotidien dans le volume `sauvegardes`).
- Base : MySQL partagé de `/opt/databases` (conteneur `databases-mysql-1`), joint par le réseau Docker externe `databases`. Base `fiaram_toamasina`, compte dédié `fiaram`.
- `log_bin_trust_function_creators=1` est activé sur ce MySQL pour que le compte dédié puisse créer les déclencheurs.
- Exposition : Caddy sur l'hôte (`/etc/caddy/Caddyfile`) publie `fiaram.toamasina.softika.mg` vers `127.0.0.1:3210`.
- Derrière le proxy, `req.url` porte l'adresse interne du conteneur : les redirections des routes API sont relatives et `import/origine.ts` contrôle l'origine avec `X-Forwarded-Host` / `Host`.
- Build : le `Dockerfile` fournit une `DATABASE_URL` factice pendant `next build` ; `.dockerignore` exclut `deploy/` et les fichiers `.env*`.
- Tableau de bord billetterie : totaux de tous les événements en cours. Le détail d'un événement s'ouvre depuis Événements.
- Clôture d'un événement : l'argent payé non versé part en caisse ; nom et signature obligatoires, remarque facultative. Le bouton « Verser en caisse » demande le même nom, la même signature et une remarque facultative.
- Carte des numéros : un billet déjà confié, réservé, payé ou consommé est marqué pris et ne peut plus être choisi.
- Billets d'un événement clôturé : les statistiques (reçu, reste, non versé, détail par type) s'affichent au-dessus de la liste.
- Export du registre : la période proposée par défaut est « Entre deux dates ».
- Ticket imprimé : le nombre de billets, pas leurs numéros, en caractères plus petits. La liste des billets consommés d'une personne n'est repliée qu'au-delà de 5.
- Billets consommés non payés : recherche, sélection multiple et encaissement de la sélection.
- Registre exporté : une ligne « Vola sisa teo aloha » apparaît quand la période commence après des opérations antérieures.
- Temps réel : `scripts/demarrer.mjs` lance Next sur le port interne et la passerelle sur le port public. La passerelle accepte `/temps-reel` seulement si `/api/temps-reel/session` valide le cookie, et `/temps-reel/publier` seulement depuis la boucle locale. Après une écriture, les écrans ouverts se mettent à jour sans recharger la page. Caddy transmet déjà les WebSocket avec `reverse_proxy`.
- Navigation : le menu précharge les pages et affiche tout de suite un squelette léger pendant le chargement.
- Personne : un seul sampana. Après la création, retour à la liste.
- Sauvegardes : la liste de l'écran Import est paginée.
- Registre PDF : l'antony et la fanamarinana passent à la ligne au lieu d'être coupés.
