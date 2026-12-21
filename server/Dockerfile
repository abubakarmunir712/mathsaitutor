FROM node:24-slim
# openssl is needed by the Prisma schema engine (migrations).
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

# Run as the unprivileged "node" user (uid 1000) from here on.
WORKDIR /app
RUN chown node:node /app
USER node

COPY --chown=node:node package.json package-lock.json prisma.config.ts ./
COPY --chown=node:node prisma ./prisma
# prisma.config.ts reads DATABASE_URL; generate doesn't connect, so any value works at build time.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm ci

COPY --chown=node:node . .
RUN npm run build

ENV NODE_ENV=production
EXPOSE 4000
# On every start: apply migrations, fill an empty database and create the first admin
# (seed/first-run.ts, safe to repeat), then start the API. Dev dependencies stay on purpose:
# the Prisma CLI and tsx are needed for these steps and for `docker compose exec api npm run admin`.
CMD ["sh", "-c", "npx prisma migrate deploy && npx tsx src/seed/first-run.ts && node dist/main.js"]
