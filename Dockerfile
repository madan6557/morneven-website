FROM node:24-alpine AS build

WORKDIR /app

ARG VITE_API_BASE_URL=https://backend.morneven.com/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ARG VITE_TURNSTILE_SITE_KEY=""
ENV VITE_TURNSTILE_SITE_KEY=$VITE_TURNSTILE_SITE_KEY

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:24-alpine AS runtime

WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/dist ./dist
COPY --from=build /app/server.mjs ./server.mjs
COPY --from=build /app/package.json ./package.json

EXPOSE 8080

CMD ["node", "server.mjs"]
