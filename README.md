# Atta Chakki (Gandum Khata)

## Start the app
    cp .env.example .env      # set a password in both lines
    docker compose up -d --build

Open http://localhost:8080 (from another device on the same network: http://<shop-PC-IP>:8080).
The first visit creates the owner account. Then set today's rates.

Docker Desktop must be set to start with Windows for the app to come up by itself.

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
