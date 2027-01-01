# Gestion église — comptabilité et billetterie

Application web de gestion pour l'église FJKM Fiaram Toamasina, en français et en malgache :

- **Gestion comptable** : caisse (entrées, sorties signées, solde jamais négatif, annulation sans suppression), antony, exports Excel et PDF.
- **Gestion billetterie** : événements, billets numérotés, attribution, paiement, consommation avec ticket 80 mm, duplicata, versement en caisse.
- **Personnes et sampana**, **utilisateurs et rôles**, **journal d'audit**, **import de l'ancienne application**, **sauvegardes**.

Rôles : Administrateur, Trésorier, Responsable billetterie, Lecture seule. Toutes les permissions sont vérifiées côté serveur.

## Sommaire

1. [Installation sur un poste Windows (Laragon)](#1-installation-sur-un-poste-windows-laragon)
2. [Déploiement sur un serveur (Docker Compose)](#2-déploiement-sur-un-serveur-docker-compose)
3. [Premier démarrage](#3-premier-démarrage)
4. [Reprendre les données de l'ancienne application](#4-reprendre-les-données-de-lancienne-application)
5. [Sauvegardes et restauration](#5-sauvegardes-et-restauration)
6. [Mettre à jour l'application](#6-mettre-à-jour-lapplication)
7. [Tests](#7-tests)
8. [Architecture](#8-architecture)

---

## 1. Installation sur un poste Windows (Laragon)

Prérequis : **Node.js 24** et **MySQL 8** (fourni par [Laragon](https://laragon.org)).

```powershell
npm install
copy .env.example .env
```

Dans `.env`, renseigner au minimum :

| Variable | Rôle |
| --- | --- |
| `DATABASE_URL` | base principale, ex. `mysql://root@localhost:3306/fiaram_toamasina` |
| `DATABASE_URL_TEST` | base des tests, son nom **doit** finir par `_test` |
| `APP_URL` | adresse de l'application (liens d'activation et de mot de passe) |
| `SEED_ADMIN_NOM`, `SEED_ADMIN_TELEPHONE`, `SEED_ADMIN_PASSWORD` | premier administrateur, qui se connecte avec ce téléphone (mot de passe : 10 caractères min.) |
| `MYSQLDUMP_PATH`, `MYSQL_PATH` | chemins de `mysqldump.exe` et `mysql.exe` de Laragon, pour les sauvegardes |

Créer les deux bases dans MySQL (HeidiSQL de Laragon ou ligne de commande) :

```sql
CREATE DATABASE fiaram_toamasina      CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE DATABASE fiaram_toamasina_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
```

Puis :

```powershell
npm run db:migrate          # tables, contraintes, déclencheurs, données de référence
npm run db:seed             # premier administrateur (SEED_ADMIN_* du .env)
npm run dev                 # http://localhost:3000
```

Pour un usage quotidien sur ce poste (plus rapide que `dev`) :

```powershell
npm start
```

Il n'y a pas de « mot de passe oublié » en libre accès : en cas d'oubli, l'administrateur génère un lien de réinitialisation depuis **Utilisateurs** et le transmet à la personne.

## 2. Déploiement sur un serveur (Docker Compose)

Prérequis : Docker et Docker Compose. Trois services : `db` (MySQL 8.4), `app` (l'application), `sauvegarde` (sauvegarde quotidienne).

```bash
cp .env.docker.example .env.docker      # mots de passe MySQL, APP_URL, SMTP, sauvegardes
docker compose --env-file .env.docker up -d --build
docker compose exec -e ADMIN_EMAIL=admin@mon-eglise.mg -e ADMIN_PASSWORD='<mot de passe>' app node scripts/creer-admin.mjs
```

- Les migrations s'appliquent automatiquement au démarrage du conteneur `app`.
- Servir l'application derrière **HTTPS** (Caddy, Nginx, Traefik…), qui transmet l'en-tête `X-Forwarded-Proto`. L'application redirige alors toute requête `http://` vers `https://` et envoie l'en-tête HSTS (le navigateur n'utilise plus que HTTPS pendant un an). En HTTP simple sur un réseau local uniquement, mettre `COOKIE_SECURE=false` : ni redirection ni HSTS.
- Favicon : le logo envoyé dans **Paramètres de l'église**, sinon une icône par défaut. `robots.txt` interdit l'exploration par les moteurs de recherche.
- `creer-admin.mjs` ne fait rien si un utilisateur existe déjà.
- Ne jamais commiter `.env` ni `.env.docker`.

### Sur le VPS de l'église (Caddy + MySQL déjà en Docker)

Le serveur a déjà Caddy (sur l'hôte) et un MySQL en Docker (`/opt/databases`). L'application rejoint le réseau Docker de ce MySQL et n'écoute que sur `127.0.0.1` ; Caddy la publie en HTTPS.

1. Récupérer le code : `git clone https://github.com/mitondrasoaSamuel/fiaram_toamasina.git` (installé dans `/opt/fiaram-toamasina`).
2. Créer la base et son utilisateur dans le MySQL existant : modifier le mot de passe dans `deploy/creer-base.sql`, puis `sudo docker exec -i databases-mysql-1 mysql -uroot -p < deploy/creer-base.sql`. Ce script active aussi `log_bin_trust_function_creators`, nécessaire à la création des déclencheurs.
3. `cp deploy/.env.vps.example deploy/.env.vps` et remplir : réseau Docker et nom du conteneur MySQL (`docker network ls`, `docker ps`), mot de passe, port, adresse publique.
4. `bash deploy/deployer.sh` : construit l'image, applique les migrations et démarre l'application et les sauvegardes quotidiennes.
5. Premier administrateur (une seule fois) :
   `sudo docker compose -f deploy/docker-compose.vps.yml --env-file deploy/.env.vps exec -e ADMIN_TELEPHONE=<téléphone> -e ADMIN_PASSWORD=<mot de passe> app node scripts/creer-admin.mjs`
6. Ajouter le bloc de `deploy/Caddyfile.exemple` à `/etc/caddy/Caddyfile` (avec le vrai nom de domaine), puis `sudo systemctl reload caddy`.

Mises à jour : `bash deploy/deployer.sh`.

## 3. Premier démarrage

1. Se connecter avec le compte administrateur, puis **changer son mot de passe** (menu du profil → Mon profil).
2. **Paramètres de l'église** : nom, sous-titre, logo, couleurs, pied des tickets.
3. **Sampana** et **Antony** : compléter les listes.
4. **Utilisateurs** : créer les comptes (trésorier, responsable billetterie…) avec leur **numéro de téléphone**, qui sert d'identifiant de connexion. Un lien d'activation valable 72 h est généré ; l'envoyer à la personne (ou définir un mot de passe initial).
5. Si l'ancienne application était utilisée : importer sa sauvegarde (section 4) **avant** de saisir dans la caisse.

## 4. Reprendre les données de l'ancienne application

Menu **Administration → Import et sauvegardes** (administrateur).

1. Exporter la sauvegarde JSON de l'ancienne application.
2. **Choisir le fichier** : un **aperçu** s'affiche, rien n'est encore enregistré. Il indique ce qui sera créé et liste chaque erreur ou avertissement avec sa ligne.
3. Si les billets payés avaient déjà été encaissés dans l'ancienne caisse, laisser coché « Les paiements de billets sont déjà dans la caisse » (ils ne seront pas versés une seconde fois).
4. **Importer** : tout est écrit en une seule transaction (en cas d'incident, rien n'est écrit) et l'opération est inscrite au journal d'audit.

Ce qui est repris :

| Fichier | Dans l'application |
| --- | --- |
| `people` (name, tel, fiv, and, olo, info, photo) | Personnes (retrouvées par téléphone, sinon par nom : pas de doublon) |
| `motifs` | Antony |
| `ops` (date, type in/out, amt, why, who, sig, cancel) | Opérations de caisse d'origine « Import », dans l'ordre des dates, avec signatures et annulations |
| `events` (name, tickets : n, price, name, tel, and, sam, paid, used) | Événements, types de billets (par prix, numérotation continue), billets réservés / payés / consommés, sampana |

Règles de sécurité :

- Les opérations ne sont importées **que si la caisse est vide**, pour éviter tout doublon. Importer donc avant la première saisie.
- Un événement dont le nom existe déjà est ignoré : réimporter le même fichier ne crée pas de doublon.
- Une ligne en erreur (date invalide, montant illisible…) est ignorée et signalée ; le reste est importé.
- Un événement sans date reçoit la date du jour : la corriger ensuite dans sa fiche.

## 5. Sauvegardes et restauration

Une sauvegarde est un fichier `.sql.gz` complet : toutes les tables, photos, signatures, journal d'audit et déclencheurs. **Gardez toujours une copie hors du serveur** (clé USB, autre ordinateur, stockage en ligne).

### Depuis l'application

**Import et sauvegardes → Télécharger la base de données** donne immédiatement un fichier `.sql.gz` complet, généré par l'application (aucun outil à installer, fonctionne aussi sous Docker). **Sauvegarder maintenant** enregistre le même fichier dans le dossier des sauvegardes du serveur.

### Avec Docker

Le service `sauvegarde` en crée une chaque jour dans le dossier `./sauvegardes` du serveur et garde les 30 plus récentes (`SAUVEGARDE_INTERVALLE`, `SAUVEGARDE_GARDER` dans `.env.docker`). Elles apparaissent dans **Import et sauvegardes**, d'où l'administrateur peut les télécharger.

### Sur un poste Windows

```powershell
npm run db:sauvegarde       # crée sauvegardes\fiaram_toamasina_AAAA-MM-JJ_HHMM.sql.gz
```

Pour une sauvegarde automatique, créer une tâche dans le **Planificateur de tâches** Windows :

- Programme : `C:\Program Files\nodejs\node.exe`
- Arguments : `scripts\sauvegarde.mjs`
- Démarrer dans : le dossier de l'application
- Déclencheur : tous les jours, par exemple à 22 h

### Restaurer

La restauration **remplace tout le contenu** de la base. Arrêter l'application avant, et faire d'abord une sauvegarde de l'état actuel.

Sur un poste Windows :

```powershell
npm run db:restaurer -- sauvegardes\fiaram_toamasina_2026-12-28_2200.sql.gz --confirmer
```

Avec Docker :

```bash
docker compose stop app
gunzip -c sauvegardes/eglise_2026-12-28_2200.sql.gz | docker compose exec -T -e MYSQL_PWD='<mot de passe root MySQL>' db mysql -u root eglise
docker compose start app
```

Une sauvegarde peut aussi être restaurée dans une **autre** base (pour vérifier son contenu sans toucher à la base en service) : créer la base vide, puis pointer `DATABASE_URL` vers elle le temps de la commande.

## 6. Mettre à jour l'application

Faire une sauvegarde, puis :

- Poste Windows : `npm install`, `npm run db:migrate`, `npm run build`, redémarrer le serveur.
- Docker : `docker compose --env-file .env.docker up -d --build` (les migrations s'appliquent au démarrage).

## 7. Tests

```powershell
npm test                    # Vitest : règles métier + intégration sur la base de TEST
npm run build
npm run test:e2e            # Playwright sur le build de production et la base de TEST
```

Les tests ne touchent jamais la base principale : ils refusent toute base dont le nom ne finit pas par `_test`.

## 8. Architecture

Next.js 16 (App Router) · TypeScript strict · Tailwind CSS 4 · shadcn/ui · Lucide · **MySQL 8** · Prisma 7 (adaptateur mariadb) · Zod · next-intl · Vitest · Playwright · Docker Compose.

```
src/
  app/                     routes uniquement (pages, layouts, routes API)
    (public)/              connexion, mot de passe oublié, réinitialisation
    (app)/                 application authentifiée (menu latéral + en-tête)
    espace/                « Choisissez votre espace »
  modules/
    auth/                  sessions, mots de passe, RBAC (permissions.ts)
    personnes/             personnes et sampana
    comptabilite/          caisse, antony, exports
    billetterie/           événements, billets, tickets, versements
    administration/        utilisateurs, paramètres, journal, import, sauvegardes
    temps-reel/            diffusion WebSocket des changements
    <module>/
      schemas.ts           DTO Zod partagés formulaire ↔ serveur
      actions.ts           Server Actions : session → permission → Zod → service
      service.ts           règles métier, transactions, journal d'audit
      repository.ts        accès Prisma (reçoit le client de transaction)
      ui/                  composants du module
  components/              design system (ui/ = shadcn, ui-kit/, app-shell/)
  lib/                     db, audit, verrous, montants, dates, erreurs
  i18n/                    configuration et messages fr / mg
prisma/                    schéma, migrations (avec contraintes CHECK et déclencheurs)
scripts/                   démarrage, passerelle temps réel, premier admin, sauvegarde, restauration
tests/                     setup Vitest, tests E2E Playwright, fichiers d'exemple
```

Règles transverses :

- **Toutes les permissions sont vérifiées côté serveur** (`exigerPermissionPage` dans les pages, `actionProtegee` dans les actions, vérification explicite dans les routes API). Le menu ne fait que masquer.
- **Montants** : entiers en ariary. **Dates** : fuseau `Indian/Antananarivo`.
- **Caisse** : le solde ne devient jamais négatif, à aucune date ; une opération ne se supprime pas, elle s'annule avec un motif.
- **Billetterie** : numérotation continue par événement, premiers numéros libres attribués, consommation définitive, réimpression toujours marquée DUPLICATA, chaque paiement versé une seule fois en caisse.
- **Journal d'audit** en ajout seul : des déclencheurs MySQL refusent `UPDATE` et `DELETE`.
- **Écritures sensibles** sérialisées par verrou de ligne (`lib/locks.ts`, `SELECT … FOR UPDATE`).
- **Sessions** : jeton aléatoire en cookie `httpOnly`, seul son hash SHA-256 est en base ; mots de passe en argon2id ; 5 échecs en 15 min bloquent un identifiant.
- **Langue** choisie par cookie (pas de préfixe dans les URL).
