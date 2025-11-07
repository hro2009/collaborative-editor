FROM node:20-alpine AS base

WORKDIR /app

FROM base AS client-deps
COPY client/package*.json ./
RUN npm ci

FROM base AS server-deps
COPY server/package*.json ./
RUN npm ci

FROM base AS client-build
COPY --from=client-deps /app/node_modules ./client/node_modules
COPY client ./client
WORKDIR /app/client
RUN npm run build

FROM base AS server-build
COPY --from=server-deps /app/node_modules ./server/node_modules
COPY server ./server
WORKDIR /app/server
RUN npm run build

FROM base AS runtime
COPY --from=client-build /app/client/dist ./client/dist
COPY --from=server-build /app/server/dist ./server/dist
COPY --from=server-build /app/server/node_modules ./server/node_modules
COPY --from=server-build /app/server/package.json ./server/package.json
COPY server/data ./server/data

WORKDIR /app/server

EXPOSE 4000

CMD ["node", "dist/index.js"]

