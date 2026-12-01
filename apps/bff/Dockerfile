FROM node:26.13.1-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/bff/package.json apps/bff/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @austral/bff --include-workspace-root=false --ignore-scripts
COPY apps/bff apps/bff
RUN npm run build -w @austral/bff

FROM node:26.13.1-alpine AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/bff/package.json apps/bff/
COPY apps/web/package.json apps/web/
RUN npm ci --omit=dev --workspace @austral/bff --include-workspace-root=false --ignore-scripts

FROM node:26.13.1-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps --chown=node:node /repo/node_modules ./node_modules
COPY --from=build --chown=node:node /repo/apps/bff/dist ./dist
COPY --chown=node:node apps/bff/drizzle ./drizzle
COPY --chown=node:node apps/bff/package.json ./
USER node
EXPOSE 4000
CMD ["node", "dist/server.js"]
