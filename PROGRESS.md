# Progress

Spec: ATTA-CHAKKI-PLAN.md

## Phase 0: Foundation (done)
- [x] pnpm workspace, TypeScript
- [x] packages/calc with acceptance tests, 100% coverage
- [x] Database schema and migrations (Drizzle), append-only triggers
- [x] API and web skeletons, Docker Compose

## Phase 1: MVP
- [x] 1A: login, PIN lock, customers, rates (API + tests; screens in 1C)
- [x] 1B: deposit, atta issue + preview, wheat return, walk-in pisai, void, statement, audit log (API + DB tests)
- [x] Entry correction (void + new in one step, original rates and date)
- [x] 1C: screens, Urdu/English + RTL, idle PIN lock
- [x] 1D: receipts + print, cash register, settings, hourly backup + restore scripts, wallet-vs-ledger check
- [ ] Trial at the shop: real thermal printer, LAN access from another device

## Phase 2
- [x] WhatsApp receipt and statement (wa.me link)
- [x] Reports: daily, wheat balances, wastage, stock check, statement print
- [x] Day closing, change log screen

## Phase 3
- [ ] Weighing scale input, Electron installer, optional cloud sync
