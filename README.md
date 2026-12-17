# Atta Chakki (Gandum Khata)

## Start the app
    cp .env.example .env      # set a password in both lines
    docker compose up -d --build

Open http://localhost:8080 (from another device on the same network: http://<shop-PC-IP>:8080).
The first visit creates the owner account. Then set today's rates.

Docker Desktop must be set to start with Windows for the app to come up by itself.

## Database
By default the data stays in the local Postgres container. Set `NEON_DATABASE_URL` in `.env` to keep it
in Neon instead; the shop PC then needs internet for every entry. Tests always use the local database.
After changing it run `docker compose up -d --build`.

## Backup and restore
- The app backs up shortly after it starts and then every hour, one file per day in `backups/`
  (30 days are kept). Settings has a "Back up now" button.
- `backups/` is on the same disk as the data. For protection against a dead PC, set
  `BACKUP_FOLDER` in `.env` to a synced folder (e.g. Google Drive) or copy the files to a USB drive.
- Check that a backup can be restored (touches no shop data): `.\scripts\restore-test.ps1`
- Replace the shop data with a backup: `.\scripts\restore.ps1 backups\chakki-YYYY-MM-DD.dump`

## Forgot the password or PIN
    docker compose exec api node_modules/.bin/tsx src/scripts/reset-owner.ts "new password" 1234

## Development
    pnpm install
    pnpm db:up
    pnpm db:migrate
    pnpm dev                  # API :4000, web :5173
    pnpm test                 # uses its own database, chakki_test
    pnpm typecheck

Postgres is published on localhost:5447. `pg_dump` must be installed for backups in development.

## Online version (Vercel)
Every push to `main` deploys. `vercel.json` and `scripts/vercel-build.mjs` build the web app and one
function for the API; production builds run the database migrations.

- Database: Neon Postgres (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, added by the Vercel integration).
- `SETUP_KEY` (Vercel environment variable) is needed once, to create the owner account.
- The hourly `pg_dump` backup does not run online. Recovery relies on Neon's restore history,
  which is short on the free plan.
- The online and shop-PC versions have separate databases. Use only one of them for real entries.
