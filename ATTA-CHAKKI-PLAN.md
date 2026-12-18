# Atta Chakki Management System: Build Spec

Instructions for Claude Code. Build this app phase by phase. Start with Phase 1 (MVP). Ask before changing any business rule in this file.

Language note: UI labels and receipts must be bilingual (Urdu + English). Domain words used in this spec: gandum = wheat, atta = flour, safai = cleaning, kachra = waste/dust removed in cleaning, pisai = grinding, jama = deposit, chakki = flour mill.

---

## 1. What the app is

A single-shop flour mill app ("Gandum Khata"). One person (the Owner) operates it at the counter.

Two kinds of customers:

1. **Wallet customer.** Deposits wheat. The wheat sits in a per-customer wallet **measured in kg only**. Later the customer takes atta; the atta bill is paid out of the wallet. If the wallet is not enough, the rest is paid in cash.
2. **Walk-in customer.** Brings wheat, gets it ground immediately, takes the atta away, pays a grinding fee in cash. No wallet.

---

## 2. Business rules (do not change without asking)

1. **Wallet is kg only.** No rate is stored in the wallet. No lots, no FIFO.
2. **Rate = rate on the day of the transaction.** Today's rates are read from the `rates` table when an entry is created. Each entry stores a snapshot of the rates it used (so old receipts reprint identically).
3. **Only one wheat rate** (clean wheat). Wheat in the wallet is always clean because unclean wheat is cleaned at deposit.
4. **Deposit (jama):**
   - Weigh `gross_kg`. Choose grade: `saaf` (clean) or `ghair_saaf` (unclean).
   - If `ghair_saaf`: clean it, weigh `kachra_kg`. `net_kg = gross_kg - kachra_kg`.
   - If `saaf`: `kachra_kg = 0`, `net_kg = gross_kg`.
   - Wallet is credited with `net_kg`.
   - **Safai fee** applies to `ghair_saaf` deposits only: `safai_fee = net_kg * safai_rate`. It is paid either in **cash** or **from the wallet** (kg = `safai_fee / wheat_rate`, wheat rate of that day). The Owner picks per deposit.
5. **Atta issue (nikasi).** Only one product: **chakki atta**. *(Changed by the Owner: the old atta-rate bill is no longer used.)*
   - The customer's wheat is ground: `wheat_used_kg = atta_kg` (1 kg atta = 1 kg wheat taken from the wallet). It must not exceed the wallet (INSUFFICIENT_WALLET).
   - `fee = round0(atta_kg * pisai_saaf rate)`, collected in **cash** at the time of the entry (no credit). Example: wallet 100 kg, atta 20 kg, pisai Rs 8 -> wallet 80 kg, cash Rs 160.
   - The pisai rate is stored on the issue (`issues.pisai_rate`); `bill_total` = `cash_paid` = fee. Old issues (before this change, `pisai_rate` null) keep their old atta/wheat rate fields and receipt.
6. **Wheat return (wapas).** A customer may take wheat back **in kg only**, up to the wallet balance. **We never buy wheat for money.** No cash option.
7. **Walk-in pisai:**
   - Weigh `gross_kg`, choose grade. If `ghair_saaf`, clean it and weigh `kachra_kg`; `net_kg = gross_kg - kachra_kg`.
   - Weigh `atta_out_kg` after grinding (for yield % reporting only).
   - `fee = net_kg * pisai_rate[grade]`. `pisai_saaf` and `pisai_ghair_saaf` are two separate rates; the ghair_saaf rate already includes cleaning.
   - Paid in cash immediately. No credit.
   - **Own wheat from the wallet (added later, Owner's decision):** a wallet customer can have wheat taken out of their wallet and ground for them. It is clean wheat (no kachra), so `fee = kg * pisai_saaf`, collected in cash, rounded to whole rupees. The kg leave the wallet (ledger type `pisai_wallet`, never below zero). Stored as a `pisai_jobs` row with `from_wallet = true`. Void and correction work like any other entry; a correction uses the original entry's rate. "Give atta" (rule 5) now works the same way: kg for kg, pisai fee in cash.
8. **Kachra and chokar (bran) are not tracked as stock.** `kachra_kg` is only recorded per entry for wastage reports.
9. **Wallet can never go negative** (DB CHECK + service-level validation).
10. **Ledger, not edits.** Wallet balance = sum of `ledger_entries.wheat_kg_delta`. Entries are append-only. "Delete" = **void**, which creates a reverse entry. Editing an entry = void + create new, inside one transaction, with a reason. The corrected entry uses the rates of the original entry (its snapshot; a rate the original did not use comes from the original date) and keeps the original date. Cash differences are recorded on the day of the correction.
11. **Day closing.** After a day is closed, changing any entry of that day requires a written reason (stored in `audit_logs`).
12. **Customers:** deletable only if they have no entries; otherwise archive.
13. **Single user.** One Owner login (username + password), screen lock with PIN. No roles. Keep `audit_logs` anyway.
14. **Units:** kg everywhere. Display option to also show **man** (1 man = 40 kg).
15. **Numbers:** kg = `NUMERIC(12,3)`. Rs = `NUMERIC(12,2)`. Never use floating point for money or weight. In code use a decimal library (`decimal.js` or `big.js`) or integer milli-kg / paisa.
    - `wheat_used_kg` is rounded to 3 decimals (round half up).
    - Money values are rounded to 2 decimals; UI shows whole rupees.
    - Any cash actually collected (atta cash due, cash safai fee, pisai fee) is rounded half up to whole rupees, and that rounded amount is what is stored. A safai fee paid from the wallet is not rounded to whole rupees.

---

## 3. Acceptance tests (write these first, as unit tests of the calculation module)

Example rates (test fixtures only): Day 1: wheat 100, atta 110, safai 2. Day 2: wheat 105, atta 115.

| # | Action | Expected wallet kg after | Expected detail |
|---|---|---|---|
| 1 | Deposit 100 kg ghair_saaf, kachra 4 kg, safai fee paid in cash | 96.000 | net 96; safai fee = 96 x 2 = Rs 192 cash |
| 2 | Issue atta 20 kg (Day 1) | 76.000 | wheat used 20.000 kg; pisai cash = 20 x pisai rate |
| 3 | Deposit 50 kg saaf | 126.000 | no safai fee |
| 4 | Issue atta 80 kg (Day 2, pisai Rs 9) | 46.000 | wheat used 80.000 kg; cash Rs 720 |
| 5 | Issue atta 46 kg (Day 2) | 0.000 | cash Rs 414; atta 50 kg would be rejected (INSUFFICIENT_WALLET) |

Also test:
- Safai fee paid from the wallet: fee Rs 192, wheat rate 100 -> 1.920 kg deducted; wallet = 96 - 1.920.
- Wheat return larger than balance is rejected.
- Void of a deposit that was already partly consumed is rejected if the wallet would go negative.
- Void of an atta issue restores exactly `wheat_used_kg`.
- Walk-in: 40 kg saaf at Rs 8 = Rs 320; 40 kg ghair_saaf, kachra 1.5 -> net 38.5 x Rs 10 = Rs 385.
- Rate changes between two entries never alter the stored snapshot of the old entry.

---

## 4. Tech stack

- **Backend:** Node.js + Express + TypeScript, `zod` validation, PostgreSQL, Prisma (or Drizzle), `decimal.js`.
- **Frontend:** React + TypeScript + Vite + Tailwind, TanStack Query, react-hook-form + zod, i18n (Urdu RTL + English; Urdu font: Noto Nastaliq Urdu).
- **Auth:** single Owner account, password hashed with argon2/bcrypt, session cookie (httpOnly), PIN screen lock on the client after idle time.
- **Printing:** receipts as printable HTML for 58/80 mm thermal printers (browser print). ESC/POS later if needed.
- **WhatsApp (Phase 2):** start with a `wa.me` click-to-chat link carrying the receipt text. Cloud API later.
- **Run mode:** runs on the shop PC (LAN). Docker Compose (api + postgres + web). Offline-capable, no internet needed.
- **Backup:** nightly `pg_dump` to a local folder + optional cloud copy. Include a restore script and a restore test.
- **Tests:** Vitest + Supertest. Calculation module is pure functions with 100% test coverage.
- Add a nullable-free `shop_id` column to main tables from the start (default 1) so multi-shop is possible later.

Suggested layout:

```
atta-chakki/
  apps/
    api/        # express, prisma, services, routes
    web/        # react app
  packages/
    calc/       # pure calculation functions + tests (shared by api and web)
  docker-compose.yml
  ATTA-CHAKKI-PLAN.md
```

`packages/calc` must expose: `netKg`, `wastagePct`, `safaiFee`, `attaBill`, `settleFromWallet`, `pisaiFee`. The web app uses the same functions for live previews, the API uses them for the final numbers (the API result is authoritative).

---

## 5. Database (PostgreSQL)

```sql
-- shop_id omitted below for brevity; add shop_id INT NOT NULL DEFAULT 1 to all tables.

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  pin_hash TEXT
);

CREATE TABLE customers (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  notes TEXT,
  wallet_kg NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (wallet_kg >= 0), -- cached, equals SUM(ledger)
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON customers (name);
CREATE INDEX ON customers (phone);

CREATE TYPE rate_kind AS ENUM ('wheat','atta','safai_fee','pisai_saaf','pisai_ghair_saaf');
CREATE TABLE rates (
  id SERIAL PRIMARY KEY,
  kind rate_kind NOT NULL,
  rate NUMERIC(12,2) NOT NULL CHECK (rate >= 0),   -- Rs per kg
  effective_from DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (kind, effective_from)
);

CREATE TYPE grade AS ENUM ('saaf','ghair_saaf');
CREATE TYPE entry_status AS ENUM ('active','void');

CREATE TABLE deposits (
  id SERIAL PRIMARY KEY,
  receipt_no TEXT UNIQUE NOT NULL,           -- J-0001
  customer_id INT NOT NULL REFERENCES customers(id),
  gross_kg NUMERIC(12,3) NOT NULL CHECK (gross_kg > 0),
  grade grade NOT NULL,
  kachra_kg NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (kachra_kg >= 0),
  net_kg NUMERIC(12,3) NOT NULL CHECK (net_kg > 0),
  safai_rate NUMERIC(12,2) NOT NULL DEFAULT 0,     -- snapshot
  safai_fee NUMERIC(12,2) NOT NULL DEFAULT 0,
  safai_fee_mode TEXT CHECK (safai_fee_mode IN ('cash','wallet')),
  wheat_rate NUMERIC(12,2) NOT NULL,               -- snapshot (used if fee paid from wallet)
  fee_kg_from_wallet NUMERIC(12,3) NOT NULL DEFAULT 0,
  status entry_status NOT NULL DEFAULT 'active',
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE issues (                              -- atta nikasi
  id SERIAL PRIMARY KEY,
  receipt_no TEXT UNIQUE NOT NULL,                 -- A-0001
  customer_id INT NOT NULL REFERENCES customers(id),
  atta_kg NUMERIC(12,3) NOT NULL CHECK (atta_kg > 0),
  atta_rate NUMERIC(12,2) NOT NULL,                -- snapshot
  wheat_rate NUMERIC(12,2) NOT NULL,               -- snapshot
  bill_total NUMERIC(12,2) NOT NULL,
  wheat_used_kg NUMERIC(12,3) NOT NULL,
  cash_paid NUMERIC(12,2) NOT NULL DEFAULT 0,
  status entry_status NOT NULL DEFAULT 'active',
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE withdrawals (                         -- wheat wapas, kg only
  id SERIAL PRIMARY KEY,
  receipt_no TEXT UNIQUE NOT NULL,                 -- W-0001
  customer_id INT NOT NULL REFERENCES customers(id),
  kg NUMERIC(12,3) NOT NULL CHECK (kg > 0),
  status entry_status NOT NULL DEFAULT 'active',
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE pisai_jobs (                          -- walk-in, no wallet
  id SERIAL PRIMARY KEY,
  receipt_no TEXT UNIQUE NOT NULL,                 -- P-0001
  customer_id INT REFERENCES customers(id),        -- nullable
  customer_label TEXT,                             -- optional name for walk-in
  gross_kg NUMERIC(12,3) NOT NULL CHECK (gross_kg > 0),
  grade grade NOT NULL,
  kachra_kg NUMERIC(12,3) NOT NULL DEFAULT 0,
  net_kg NUMERIC(12,3) NOT NULL,
  atta_out_kg NUMERIC(12,3),
  rate NUMERIC(12,2) NOT NULL,                     -- snapshot of pisai rate used
  fee NUMERIC(12,2) NOT NULL,
  status entry_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ledger_entries (                      -- append-only wallet history
  id BIGSERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id),
  type TEXT NOT NULL CHECK (type IN ('deposit','safai_fee_wallet','issue','withdrawal','void')),
  wheat_kg_delta NUMERIC(12,3) NOT NULL,
  ref_table TEXT NOT NULL,
  ref_id INT NOT NULL,
  voids_entry_id BIGINT REFERENCES ledger_entries(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON ledger_entries (customer_id, created_at);

CREATE TABLE cash_entries (                        -- daily cash register
  id BIGSERIAL PRIMARY KEY,
  entry_date DATE NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('safai_fee','issue_cash','pisai','void')),
  amount NUMERIC(12,2) NOT NULL,                   -- negative for voids
  ref_table TEXT NOT NULL,
  ref_id INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE day_closings (
  entry_date DATE PRIMARY KEY,
  totals JSONB NOT NULL,
  closed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id BIGSERIAL PRIMARY KEY,
  action TEXT NOT NULL,
  table_name TEXT NOT NULL,
  record_id INT,
  old_json JSONB,
  new_json JSONB,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE settings (key TEXT PRIMARY KEY, value JSONB NOT NULL);
-- settings keys: shop_name, shop_phone, receipt_footer_ur, receipt_footer_en,
-- wastage_warn_pct (default 8), pisai_fee_basis ('net' default | 'gross'), show_man (bool), idle_lock_minutes
```

Receipt numbers: one Postgres SEQUENCE per prefix (J, A, W, P) so there are no gaps from rollbacks of other types. Rates are looked up as: the row with the greatest `effective_from <= today` per `kind`. If a needed rate is missing, block the entry with a clear message.

### Transaction rules

Every create/void runs in **one DB transaction**: `SELECT ... FOR UPDATE` on the customer row, validate, insert entry, insert ledger rows, insert cash rows, update `customers.wallet_kg`, insert audit log. Nightly job verifies `customers.wallet_kg == SUM(ledger_entries.wheat_kg_delta)` and warns on mismatch.

Ledger rows per entry:
- Deposit: `+net_kg` (type `deposit`). If safai fee paid from wallet: also `-fee_kg_from_wallet` (type `safai_fee_wallet`).
- Issue: `-wheat_used_kg` (type `issue`).
- Withdrawal: `-kg` (type `withdrawal`).
- Void: the exact opposite of each original row, with `voids_entry_id` set, plus negative cash rows.

---

## 6. API (REST, JSON, all behind login)

```
POST   /auth/login            POST /auth/logout        POST /auth/unlock (PIN)

GET    /customers?q=          POST /customers          PATCH /customers/:id
POST   /customers/:id/archive DELETE /customers/:id    (only if no entries)
GET    /customers/:id/statement?from=&to=              (ledger + entries)

GET    /rates/current         GET /rates/history       POST /rates

POST   /deposits              POST /deposits/:id/void
POST   /issues/preview        POST /issues             POST /issues/:id/void
POST   /withdrawals           POST /withdrawals/:id/void
POST   /pisai                 POST /pisai/:id/void

GET    /receipts/:type/:id    (print-ready HTML, bilingual)
GET    /cash/today            GET /reports/daily?date=
POST   /days/:date/close
GET    /reports/wastage  /reports/wheat-balances  /reports/stock-check

POST   /backup/run            GET /settings   PUT /settings
```

`POST /issues/preview` returns bill, wheat to be used, remaining wallet, and cash due, so the UI can show them before saving. The save endpoint recomputes everything server-side.

---

## 7. Screens

| Screen | Content |
|---|---|
| Login / PIN lock | Username + password; PIN on idle |
| Dashboard | Today's deposits kg, atta issued kg, cash in, total wheat held for customers, today's kachra |
| Customers | Search by name/phone, wallet kg shown in the list, "New customer" |
| Customer profile | Top card: wallet kg (and man). Tabs: History, Deposits, Atta, Statement. Buttons: New deposit, Issue atta, Return wheat |
| New deposit | Customer, gross kg, grade, (ghair_saaf: kachra kg, auto net kg, safai fee, pay by cash/wallet), confirm, receipt dialog |
| Issue atta | Customer, atta kg; live panel: today's rates, bill, wheat to be used, wallet after, cash due (yellow warning when > 0), confirm |
| Walk-in pisai | Optional name, gross kg, grade, kachra kg, net kg, atta out kg, fee (cash), confirm |
| Rates | Today's rates in large type, set new rates, history |
| Cash register | Today's cash entries and total, close day |
| Reports | Daily summary, customer statement, wastage, wheat balances, stock check |
| Settings | Shop info, receipt text, thresholds, PIN, backup |

UX rules: large buttons, keyboard-first forms, Enter to confirm, Urdu/English toggle, RTL when Urdu, always show a preview before saving, after saving show a receipt dialog (Print, WhatsApp, New entry). Highlight wastage above `wastage_warn_pct`. Block invalid input in the form (zero, negative, kachra > gross).

---

## 8. Receipts (58/80 mm, bilingual)

- **Deposit receipt:** shop name, receipt no, date/time, customer, gross kg, kachra kg, net kg, grade, safai fee (and how paid), new wallet balance.
- **Atta receipt:** receipt no, atta kg, atta rate, wheat rate, bill, wheat used (kg), cash paid, new wallet balance.
- **Wheat return receipt:** kg returned, new wallet balance.
- **Pisai receipt:** gross, kachra, net, atta out, rate, fee.

Every receipt shows the rates that were used on that day (from the snapshot).

---

## 9. Reports

Daily summary (deposits kg, atta kg, pisai kg, cash, kachra) · Customer statement (print / WhatsApp PDF) · Wheat balance list (total wheat the mill holds for customers) · Wastage report (per customer and per month, wastage %) · Stock check (sum of wallets vs physical count entered by the Owner) · Rate history.

---

## 10. Build order

1. **Phase 0:** project skeleton, Docker Compose, DB migrations, `packages/calc` with all acceptance tests passing.
2. **Phase 1 (MVP):** auth, customers, rates, deposits (with safai), atta issue with preview, wheat return, walk-in pisai, cash register, bilingual receipts + print, nightly backup, void flow, audit log.
3. **Phase 2:** WhatsApp receipt sharing, reports, daily closing, stock check, audit screens.
4. **Phase 3:** digital weighing scale input, Electron installer, optional cloud sync.

## 11. Working rules for Claude Code

- Implement the calculation functions and their tests before any UI.
- Never compute money or weight with JS floats.
- Never mutate or delete ledger rows; always append.
- Keep all business rules in `packages/calc` and the API services, never only in the UI.
- Show rates and calculations in the UI before every save.
- If a rule is unclear or two rules conflict, stop and ask instead of guessing.
