import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn, bigint, bigserial, boolean, check, date, index, integer, jsonb, numeric, pgEnum,
  pgSequence, pgTable, primaryKey, serial, text, timestamp, unique, uniqueIndex,
} from 'drizzle-orm/pg-core';

export const rateKind = pgEnum('rate_kind', ['wheat', 'atta', 'safai_fee', 'pisai_saaf', 'pisai_ghair_saaf']);
export const grade = pgEnum('grade', ['saaf', 'ghair_saaf']);
export const entryStatus = pgEnum('entry_status', ['active', 'void']);

// One sequence per receipt prefix.
export const depositReceiptSeq = pgSequence('receipt_j_seq');
export const issueReceiptSeq = pgSequence('receipt_a_seq');
export const withdrawalReceiptSeq = pgSequence('receipt_w_seq');
export const pisaiReceiptSeq = pgSequence('receipt_p_seq');

// numeric columns come back as strings, so no weight or money ever becomes a JS float.
const kg = (name: string) => numeric(name, { precision: 12, scale: 3 });
const rs = (name: string) => numeric(name, { precision: 12, scale: 2 });
const shopId = () => integer('shop_id').notNull().default(1);
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const status = () => entryStatus('status').notNull().default('active');
const customerRef = () => integer('customer_id').references(() => customers.id);

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  shopId: shopId(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  pinHash: text('pin_hash'),
});

export const customers = pgTable(
  'customers',
  {
    id: serial('id').primaryKey(),
    shopId: shopId(),
    name: text('name').notNull(),
    phone: text('phone'),
    address: text('address'),
    notes: text('notes'),
    walletKg: kg('wallet_kg').notNull().default('0'), // cached, equals SUM(ledger)
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index('customers_name_idx').on(t.name),
    index('customers_phone_idx').on(t.phone),
    check('customers_wallet_not_negative', sql`${t.walletKg} >= 0`),
  ],
);

export const rates = pgTable(
  'rates',
  {
    id: serial('id').primaryKey(),
    shopId: shopId(),
    kind: rateKind('kind').notNull(),
    rate: rs('rate').notNull(),
    effectiveFrom: date('effective_from').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique('rates_kind_date_unique').on(t.shopId, t.kind, t.effectiveFrom),
    check('rates_rate_not_negative', sql`${t.rate} >= 0`),
  ],
);

export const deposits = pgTable(
  'deposits',
  {
    id: serial('id').primaryKey(),
    shopId: shopId(),
    receiptNo: text('receipt_no').notNull(),
    customerId: customerRef().notNull(),
    grossKg: kg('gross_kg').notNull(),
    grade: grade('grade').notNull(),
    kachraKg: kg('kachra_kg').notNull().default('0'),
    netKg: kg('net_kg').notNull(),
    safaiRate: rs('safai_rate').notNull().default('0'),
    safaiFee: rs('safai_fee').notNull().default('0'),
    safaiFeeMode: text('safai_fee_mode', { enum: ['cash', 'wallet'] }),
    wheatRate: rs('wheat_rate').notNull(),
    feeKgFromWallet: kg('fee_kg_from_wallet').notNull().default('0'),
    status: status(),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('deposits_receipt_unique').on(t.shopId, t.receiptNo),
    index('deposits_customer_idx').on(t.customerId, t.createdAt),
    check('deposits_gross_positive', sql`${t.grossKg} > 0`),
    check('deposits_kachra_not_negative', sql`${t.kachraKg} >= 0`),
    check('deposits_net_positive', sql`${t.netKg} > 0`),
    check('deposits_net_matches', sql`${t.netKg} = ${t.grossKg} - ${t.kachraKg}`),
    check('deposits_saaf_no_kachra', sql`${t.grade} <> 'saaf' OR ${t.kachraKg} = 0`),
    check('deposits_fee_mode', sql`${t.safaiFeeMode} IN ('cash','wallet')`),
  ],
);

export const issues = pgTable(
  'issues',
  {
    id: serial('id').primaryKey(),
    shopId: shopId(),
    receiptNo: text('receipt_no').notNull(),
    customerId: customerRef().notNull(),
    attaKg: kg('atta_kg').notNull(),
    attaRate: rs('atta_rate').notNull(),
    wheatRate: rs('wheat_rate').notNull(),
    billTotal: rs('bill_total').notNull(),
    wheatUsedKg: kg('wheat_used_kg').notNull(),
    pisaiRate: rs('pisai_rate'),
    cashPaid: rs('cash_paid').notNull().default('0'),
    status: status(),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('issues_receipt_unique').on(t.shopId, t.receiptNo),
    index('issues_customer_idx').on(t.customerId, t.createdAt),
    check('issues_atta_positive', sql`${t.attaKg} > 0`),
  ],
);

export const withdrawals = pgTable(
  'withdrawals',
  {
    id: serial('id').primaryKey(),
    shopId: shopId(),
    receiptNo: text('receipt_no').notNull(),
    customerId: customerRef().notNull(),
    kg: kg('kg').notNull(),
    status: status(),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('withdrawals_receipt_unique').on(t.shopId, t.receiptNo),
    index('withdrawals_customer_idx').on(t.customerId, t.createdAt),
    check('withdrawals_kg_positive', sql`${t.kg} > 0`),
  ],
);

export const pisaiJobs = pgTable(
  'pisai_jobs',
  {
    id: serial('id').primaryKey(),
    shopId: shopId(),
    receiptNo: text('receipt_no').notNull(),
    customerId: customerRef(),
    customerLabel: text('customer_label'),
    /** The customer's own wheat, taken out of the wallet and ground for them. */
    fromWallet: boolean('from_wallet').notNull().default(false),
    grossKg: kg('gross_kg').notNull(),
    grade: grade('grade').notNull(),
    kachraKg: kg('kachra_kg').notNull().default('0'),
    netKg: kg('net_kg').notNull(),
    attaOutKg: kg('atta_out_kg'),
    rate: rs('rate').notNull(),
    fee: rs('fee').notNull(),
    status: status(),
    createdAt: createdAt(),
  },
  (t) => [
    unique('pisai_receipt_unique').on(t.shopId, t.receiptNo),
    check('pisai_gross_positive', sql`${t.grossKg} > 0`),
    check('pisai_net_matches', sql`${t.netKg} = ${t.grossKg} - ${t.kachraKg}`),
  ],
);

export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    shopId: shopId(),
    customerId: customerRef().notNull(),
    type: text('type', { enum: ['deposit', 'safai_fee_wallet', 'issue', 'withdrawal', 'pisai_wallet', 'void'] }).notNull(),
    wheatKgDelta: kg('wheat_kg_delta').notNull(),
    refTable: text('ref_table').notNull(),
    refId: integer('ref_id').notNull(),
    voidsEntryId: bigint('voids_entry_id', { mode: 'number' }).references((): AnyPgColumn => ledgerEntries.id),
    createdAt: createdAt(),
  },
  (t) => [
    index('ledger_customer_idx').on(t.customerId, t.createdAt),
    uniqueIndex('ledger_void_once').on(t.voidsEntryId),
    check('ledger_type', sql`${t.type} IN ('deposit','safai_fee_wallet','issue','withdrawal','pisai_wallet','void')`),
  ],
);

export const cashEntries = pgTable(
  'cash_entries',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    shopId: shopId(),
    entryDate: date('entry_date').notNull(),
    source: text('source', { enum: ['safai_fee', 'issue_cash', 'pisai', 'void'] }).notNull(),
    amount: rs('amount').notNull(), // negative for voids
    refTable: text('ref_table').notNull(),
    refId: integer('ref_id').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('cash_date_idx').on(t.entryDate),
    check('cash_source', sql`${t.source} IN ('safai_fee','issue_cash','pisai','void')`),
  ],
);

export const dayClosings = pgTable(
  'day_closings',
  {
    shopId: shopId(),
    entryDate: date('entry_date').notNull(),
    totals: jsonb('totals').notNull(),
    closedAt: timestamp('closed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.shopId, t.entryDate] })],
);

export const auditLogs = pgTable('audit_logs', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  shopId: shopId(),
  action: text('action').notNull(),
  tableName: text('table_name').notNull(),
  recordId: integer('record_id'),
  oldJson: jsonb('old_json'),
  newJson: jsonb('new_json'),
  reason: text('reason'),
  createdAt: createdAt(),
});

export const settings = pgTable(
  'settings',
  {
    shopId: shopId(),
    key: text('key').notNull(),
    value: jsonb('value').notNull(),
  },
  (t) => [primaryKey({ columns: [t.shopId, t.key] })],
);

export const loginAttempts = pgTable('login_attempts', {
  username: text('username').primaryKey(),
  count: integer('count').notNull(),
  until: timestamp('until', { withTimezone: true }).notNull(),
});

export const sessions = pgTable('sessions', {
  tokenHash: text('token_hash').primaryKey(), // sha256 of the cookie value
  shopId: shopId(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  locked: boolean('locked').notNull().default(false),
  pinFails: integer('pin_fails').notNull().default(0),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});
