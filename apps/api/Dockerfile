FROM node:24-alpine
# pg_dump must be at least as new as the server (Neon runs 18).
RUN apk add --no-cache postgresql18-client tzdata
WORKDIR /app
RUN npm install -g pnpm@11.1.2
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/calc/package.json packages/calc/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @chakki/api...
COPY packages/calc packages/calc
COPY apps/api apps/api
WORKDIR /app/apps/api
RUN mkdir -p /backups && chown node /backups
USER node
CMD ["sh", "-c", "node_modules/.bin/tsx src/db/migrate.ts && exec node_modules/.bin/tsx src/server.ts"]
