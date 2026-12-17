FROM node:24-alpine AS build
WORKDIR /app
RUN npm install -g pnpm@11.1.2
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/calc/package.json packages/calc/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter @chakki/web...
COPY packages/calc packages/calc
COPY apps/web apps/web
RUN pnpm --filter @chakki/web build

FROM nginx:alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
