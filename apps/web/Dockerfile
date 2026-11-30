FROM node:26.13.1-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/web/package.json apps/web/
COPY apps/bff/package.json apps/bff/
RUN npm ci --workspace @austral/web --include-workspace-root=false --ignore-scripts
COPY apps/web apps/web
RUN npm run build -w @austral/web

FROM nginxinc/nginx-unprivileged:1.31.7-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
