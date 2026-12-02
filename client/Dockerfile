# Built from the repo root: docker build -f client/Dockerfile .
FROM node:24-slim AS build
WORKDIR /app
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# Caddy serves the static app, proxies /api to the backend and handles HTTPS.
FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
