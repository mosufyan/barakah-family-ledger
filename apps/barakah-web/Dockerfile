# Barakah on Google Cloud Run: a small image that scales to zero.
# Pinned by digest (node:22-bookworm-slim, same as the portfolio) so a changed base image can't slip in.
FROM node:26-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
# The commit this image is built from, named on error reports (lib/release.js).
ARG RELEASE=""
RUN npx vite build

FROM node:26-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214 AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
COPY --from=build /app/dist ./dist
COPY api ./api
COPY lib ./lib
COPY src ./src
COPY cursor ./cursor
COPY migrations ./migrations
COPY scripts/migrate.mjs ./scripts/migrate.mjs
COPY server.js ./
ARG RELEASE=""
ENV RELEASE=$RELEASE
USER node
EXPOSE 8080
# Secrets arrive as one bundle (lib/loadSecrets.js). Migrations hold a Postgres advisory lock, so instances starting together apply them once.
CMD ["sh", "-c", "node --import ./lib/loadSecrets.js scripts/migrate.mjs && exec node --import ./lib/loadSecrets.js server.js"]
