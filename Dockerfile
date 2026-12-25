# syntax=docker/dockerfile:1.7
FROM node:24-alpine AS build

WORKDIR /app

ARG VITE_API_BASE_URL=https://api.morneven.com/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ARG VITE_TURNSTILE_SITE_KEY=""
ENV VITE_TURNSTILE_SITE_KEY=$VITE_TURNSTILE_SITE_KEY

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

FROM node:24-alpine AS runtime

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
ENV NODE_OPTIONS="--max-old-space-size=128"

COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/server.mjs ./server.mjs
COPY --from=build --chown=node:node /app/package.json ./package.json

USER node
EXPOSE 8080

# HIVE sets http_proxy, and BusyBox wget would send this local check through it.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -Y off -qO- "http://127.0.0.1:${PORT}/health" >/dev/null 2>&1 || exit 1

CMD ["node", "server.mjs"]
