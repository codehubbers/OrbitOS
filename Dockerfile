# OrbitOS image (Next.js).
# Dev (docker-compose.yml at the repo root):  docker compose up
# Production (deploy/docker-compose.yml):     docker build -t orbitos .

# Development target: dependencies preinstalled, source comes from the
# compose bind mount, so `npm run dev` hot-reloads host edits.
FROM node:24-alpine AS dev
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json ./
# package-lock.json is not tracked in this repo, so use npm install.
RUN npm install --no-audit --no-fund --ignore-scripts
CMD ["npm", "run", "dev"]

FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json ./
# package-lock.json is not tracked in this repo, so use npm install.
RUN npm install --no-audit --no-fund --ignore-scripts
COPY . .
RUN npm run build

# The standalone output carries its own traced node_modules, so the runtime
# image only needs the server, the static assets and public/ — no full
# dependency tree.
FROM node:24-alpine AS run
# The standalone server uses node directly. Keep package managers in the
# build and dev stages so their dependencies are absent from production.
RUN apk upgrade --no-cache \
  && rm -rf /usr/local/lib/node_modules/npm /opt/yarn-* \
  && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/yarn /usr/local/bin/yarnpkg
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
CMD ["node", "server.js"]
