# syntax=docker/dockerfile:1

# OpenSSL est requis par Prisma.
FROM node:24-slim AS base
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# ---------- Dépendances ----------
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci

# ---------- Build ----------
FROM base AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# URL factice, limitée au build : le client Prisma est instancié à l'import.
RUN npx prisma generate && DATABASE_URL=mysql://build:build@localhost:3306/build npm run build

# ---------- Outils de migration (Prisma CLI seul) ----------
FROM base AS migrate
WORKDIR /migrate
RUN npm init -y >/dev/null && npm install --omit=dev prisma@7.10.1 dotenv
COPY prisma ./prisma
COPY prisma.config.ts ./

# ---------- Exécution ----------
FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN groupadd -r app && useradd -r -g app app

COPY --from=migrate --chown=app:app /migrate /migrate
WORKDIR /app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/scripts ./scripts
COPY --from=build --chown=app:app /app/node_modules/ws ./node_modules/ws
# Dossier des sauvegardes, écrit par l'application (« Sauvegarder maintenant »).
RUN mkdir -p /app/sauvegardes && chown app:app /app/sauvegardes

USER app
EXPOSE 3000
# Applique les migrations puis démarre le serveur.
CMD ["sh", "-c", "cd /migrate && npx prisma migrate deploy && cd /app && exec node scripts/demarrer.mjs"]
