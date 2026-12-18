import { D } from '@chakki/calc';
import { sql } from 'drizzle-orm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { db } from '../db';
import { getCustomer } from './customers';
import type { EntryTable } from './entry-common';
import { getEntry } from './reads';
import { getSettings } from './settings';

// The font travels inside the receipt, so Urdu prints the same on any PC without internet.
const font = readFileSync(
  createRequire(import.meta.url).resolve('@fontsource/noto-nastaliq-urdu/files/noto-nastaliq-urdu-arabic-400-normal.woff2'),
).toString('base64');

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const kg = (v: string) => `${new D(v).toFixed(3)} kg`;
const rs = (v: string) => `Rs ${new D(v).toFixed(0)}`;
const rate = (v: string) => `Rs ${new D(v).toFixed(2)}`;

type Line = [en: string, ur: string, value: string, strong?: boolean];

/**
 * Wallet balance right after the transaction that wrote this entry. It comes from the
 * append-only ledger, so a reprint always shows the same figure.
 */
async function balanceAfter(table: EntryTable, id: number): Promise<string | null> {
  const result = await db.execute<{ kg: string | null }>(sql`
    with mine as (
      select customer_id, created_at from ledger_entries
      where ref_table = ${table} and ref_id = ${id} and type <> 'void'
      limit 1
    ), last as (
      select l.customer_id, max(l.id) as id from ledger_entries l
      join mine m on m.customer_id = l.customer_id and m.created_at = l.created_at
      group by l.customer_id
    )
    select sum(l.wheat_kg_delta)::numeric(12,3) as kg from ledger_entries l
    join last on last.customer_id = l.customer_id and l.id <= last.id`);
  return result.rows[0]?.kg ?? null;
}

const TITLES: Record<EntryTable, [string, string]> = {
  deposits: ['Wheat deposit', 'گندم جمع'],
  issues: ['Atta', 'آٹا'],
  withdrawals: ['Wheat returned', 'گندم واپسی'],
  pisai_jobs: ['Grinding', 'پسائی'],
};
const OWN_WHEAT_TITLE: [string, string] = ['Grinding (own wheat)', 'اپنی گندم کی پسائی'];

function linesFor(table: EntryTable, e: any): Line[] {
  const grade: Line = e.grade === 'saaf' ? ['Grade', 'قسم', 'صاف (clean)'] : ['Grade', 'قسم', 'غیر صاف (unclean)'];
  const weights: Line[] = e.grossKg
    ? [['Gross', 'کل وزن', kg(e.grossKg)], ['Kachra', 'کچرا', kg(e.kachraKg)], ['Net', 'خالص وزن', kg(e.netKg), true], grade]
    : [];
  switch (table) {
    case 'deposits': {
      if (e.grade === 'saaf') return weights;
      const paid: Line = e.safaiFeeMode === 'wallet'
        ? ['Paid from wheat', 'گندم سے ادا', kg(e.feeKgFromWallet)]
        : ['Paid in cash', 'نقد ادا', rs(e.safaiFee), true];
      return [
        ...weights,
        ['Safai rate', 'صفائی ریٹ', `${rate(e.safaiRate)}/kg`],
        ['Safai fee', 'صفائی مزدوری', rs(e.safaiFee)],
        ['Wheat rate', 'گندم ریٹ', `${rate(e.wheatRate)}/kg`],
        paid,
      ];
    }
    case 'issues':
      return [
        ['Atta', 'آٹا', kg(e.attaKg), true],
        ['Wheat taken', 'کٹی گندم', kg(e.wheatUsedKg)],
        ...(e.pisaiRate
          ? ([['Pisai rate', 'پسائی ریٹ', `${rate(e.pisaiRate)}/kg`], ['Pisai fee paid', 'پسائی ادا', rs(e.cashPaid), true]] as Line[])
          : ([['Atta rate', 'آٹا ریٹ', `${rate(e.attaRate)}/kg`], ['Wheat rate', 'گندم ریٹ', `${rate(e.wheatRate)}/kg`], ['Bill', 'بل', rs(e.billTotal)], ['Cash paid', 'نقد ادا', rs(e.cashPaid), true]] as Line[])),
      ];
    case 'withdrawals':
      return [['Returned', 'واپس گندم', kg(e.kg), true]];
    case 'pisai_jobs':
      return [
        ...(e.fromWallet ? ([['Wheat taken from wallet', 'کھاتے سے گندم', kg(e.netKg), true]] as Line[]) : weights),
        ...(e.attaOutKg ? [['Atta out', 'حاصل آٹا', kg(e.attaOutKg)] as Line] : []),
        ['Rate', 'ریٹ', `${rate(e.rate)}/kg`],
        ['Fee paid', 'مزدوری ادا', rs(e.fee), true],
      ];
  }
}

/** The same receipt as plain text, for sending over WhatsApp. */
export async function receiptText(table: EntryTable, id: number): Promise<{ phone: string | null; text: string }> {
  const entry: any = await getEntry(table, id);
  const shop = await getSettings();
  const customer = entry.customerId ? await getCustomer(entry.customerId) : null;
  const name: string = customer?.name ?? entry.customerLabel ?? '';
  const balance = table === 'pisai_jobs' && !entry.fromWallet ? null : await balanceAfter(table, id);
  const lines = linesFor(table, entry);
  if (balance !== null) lines.push(['Wheat balance', 'بقایا گندم', kg(balance), true]);
  const when = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi', dateStyle: 'medium', timeStyle: 'short',
  }).format(entry.createdAt);
  const [titleEn, titleUr] = table === 'pisai_jobs' && entry.fromWallet ? OWN_WHEAT_TITLE : TITLES[table];
  const LRM = '\u200E';
  const rule = '━━━━━━━━━━━━━━━';
  const icon: Record<EntryTable, string> = { deposits: '🌾', issues: '🫓', withdrawals: '↩️', pisai_jobs: '⚙️' };
  const strongLines = lines.filter((l) => l[3]);
  const plainLines = lines.filter((l) => !l[3]);
  const row = ([en, ur, value]: Line) => `▫️ ${en} (${ur})${LRM}: ${value}`;
  const big = ([en, ur, value]: Line) => `*${en} · ${ur}*${LRM}\n👉 *${value}*`;
  const text = [
    `🏪 *${shop.shop_name}*`,
    shop.shop_phone ? `📞 ${shop.shop_phone}` : '',
    rule,
    `${icon[table]} *${titleEn}* · *${titleUr}*`,
    `🧾 ${entry.receiptNo}`,
    `📅 ${when}`,
    name ? `👤 *${name}*` : '',
    entry.status === 'void' ? '\n❌ *CANCELLED · منسوخ*' : '',
    rule,
    ...plainLines.map(row),
    plainLines.length && strongLines.length ? rule : '',
    ...strongLines.flatMap((l) => [big(l), ' ']),
    rule,
    shop.receipt_footer_ur ? `🙏 ${shop.receipt_footer_ur}` : '',
    shop.receipt_footer_en ? `_${shop.receipt_footer_en}_` : '',
  ].filter(Boolean).join('\n');
  return { phone: customer?.phone ?? null, text };
}

export async function renderReceipt(table: EntryTable, id: number): Promise<string> {
  const entry: any = await getEntry(table, id);
  const shop = await getSettings();
  const name: string = entry.customerId ? (await getCustomer(entry.customerId)).name : (entry.customerLabel ?? '');
  const balance = table === 'pisai_jobs' && !entry.fromWallet ? null : await balanceAfter(table, id);
  const lines = linesFor(table, entry);
  if (balance !== null) lines.push(['Wheat balance', 'بقایا گندم', kg(balance), true]);
  const when = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi', dateStyle: 'medium', timeStyle: 'short',
  }).format(entry.createdAt);
  const width = shop.receipt_width_mm;
  const [titleEn, titleUr] = table === 'pisai_jobs' && entry.fromWallet ? OWN_WHEAT_TITLE : TITLES[table];

  return `<!doctype html>
<html><head><meta charset="utf-8"><title>${escape(entry.receiptNo)}</title>
<style>
@font-face { font-family: Nastaliq; src: url(data:font/woff2;base64,${font}) format('woff2'); }
@page { size: ${width}mm auto; margin: 0; }
body { width: ${width - 8}mm; margin: 0 auto; padding: 3mm 0; font: ${width === 58 ? 11 : 13}px/1.35 Arial, sans-serif; color: #000; }
.ur { font-family: Nastaliq, serif; direction: rtl; unicode-bidi: isolate; line-height: 2; }
h1 { font-size: 1.35em; margin: 0; text-align: center; }
.center { text-align: center; }
table { width: 100%; border-collapse: collapse; border-top: 1px dashed #000; margin-top: 2mm; }
td { vertical-align: middle; padding: 0.3mm 0; }
td:last-child { text-align: right; white-space: nowrap; }
tr.strong td:last-child { font-size: 1.25em; font-weight: bold; }
.void { border: 2px solid #000; font-weight: bold; text-align: center; margin: 2mm 0; }
.foot { border-top: 1px dashed #000; margin-top: 2mm; padding-top: 1mm; text-align: center; }
</style></head><body>
<h1><bdi>${escape(shop.shop_name)}</bdi></h1>
<div class="center">${escape(shop.shop_phone)}</div>
<div class="center">${titleEn} <span class="ur">${titleUr}</span></div>
<div class="center">${escape(entry.receiptNo)} · ${when}</div>
<div class="center"><bdi>${escape(name)}</bdi></div>
${entry.status === 'void' ? '<div class="void">CANCELLED <span class="ur">منسوخ</span></div>' : ''}
<table>${lines
    .map(([en, ur, value, strong]) =>
      `<tr${strong ? ' class="strong"' : ''}><td>${en} <span class="ur">${ur}</span></td><td>${escape(value)}</td></tr>`)
    .join('')}</table>
<div class="foot"><div>${escape(shop.receipt_footer_en)}</div><div class="ur">${escape(shop.receipt_footer_ur)}</div></div>
</body></html>`;
}
