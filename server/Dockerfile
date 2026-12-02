FROM node:24-slim
WORKDIR /app
# openssl is needed by the Prisma schema engine (migrations).
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# prisma.config.ts reads DATABASE_URL; generate doesn't connect, so any value works at build time.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm ci

COPY . .
RUN npm run build

ENV NODE_ENV=production
EXPOSE 4000
# Dev dependencies are kept on purpose: the Prisma CLI runs migrations on start,
# and tsx runs the seed/admin scripts (`docker compose exec api npm run seed`).
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
