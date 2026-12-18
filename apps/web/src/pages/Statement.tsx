import { D } from '@chakki/calc';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { api, type Customer } from '../api';
import { PageLoader } from '../components/Chakki';
import { monthRange, type Range } from '../components/dates';
import { Chips } from '../components/kit';
import { useI18n } from '../i18n';
import { useSettings } from '../settings';
import { Button, Card, ErrorNote, Field, Kg, Line } from '../ui';
import { openWhatsapp } from '../whatsapp';

interface Statement {
  customer: Customer;
  openingKg: string;
  rows: { id: number; date: string; type: 'deposit' | 'safai_fee_wallet' | 'issue' | 'withdrawal' | 'void'; receiptNo: string | null; deltaKg: string; balanceKg: string }[];
}

export function StatementPage() {
  const { t } = useI18n();
  const { id } = useParams();
  const shop = useSettings();
  const [range, setRange] = useState({ from: '', to: '' });
  const query = new URLSearchParams(Object.entries(range).filter(([, v]) => v !== '')).toString();
  const data = useQuery({
    queryKey: ['statement', id, query],
    queryFn: () => api<Statement>(`/customers/${id}/statement?${query}`),
  });
  const s = data.data;
  if (!s) return data.error ? <ErrorNote error={data.error} /> : <PageLoader />;
  const closing = s.rows.at(-1)?.balanceKg ?? s.openingKg;

  const send = () => {
    const sign = (v: string) => (v.startsWith('-') ? '🔻' : '🔺');
    const lines = s.rows.map(
      (r) => `${sign(r.deltaKg)} ${r.date} · ${r.receiptNo ?? ''}\n    ${t(`t_${r.type}`)}: ${new D(r.deltaKg).abs().toFixed(3)} kg → *${r.balanceKg} kg*`,
    );
    const rule = '━━━━━━━━━━━━━━━';
    // A very long statement does not fit in a link: send the latest lines.
    const text = [
      `🏪 *${shop?.shop_name ?? ''}*`,
      shop?.shop_phone ? `📞 ${shop.shop_phone}` : '',
      rule,
      `📒 *${t('statement')}*`,
      `👤 *${s.customer.name}*`,
      range.from || range.to ? `📅 ${range.from || '…'} → ${range.to || '…'}` : '',
      rule,
      `${t('opening')}: ${s.openingKg} kg`,
      ...(lines.length > 15 ? ['…', ...lines.slice(-15)] : lines),
      rule,
      `⚖️ *${t('wallet')}*`,
      `👉 *${closing} kg*`,
      rule,
      shop?.receipt_footer_ur ? `🙏 ${shop.receipt_footer_ur}` : '',
    ].filter(Boolean).join('\n');
    void openWhatsapp(async () => ({ phone: s.customer.phone, text }));
  };

  return (
    <div className="space-y-3">
      <Chips
        label={t('date')}
        value={(['thisMonth', 'lastMonth', 'all'] as const).find((r) => monthRange(r).from === range.from && monthRange(r).to === range.to) ?? ('custom' as Range)}
        onChange={(r) => setRange(monthRange(r))}
        options={[['all', t('allTime')], ['thisMonth', t('thisMonth')], ['lastMonth', t('lastMonth')]]}
      />
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <Field type="date" label={t('from')} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
        <Field type="date" label={t('to')} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
        <span className="flex-1" />
        <Button tone="primary" onClick={() => window.print()}>{t('printPage')}</Button>
        <Button onClick={send}>{t('whatsapp')}</Button>
        <Link className="underline" to={`/customers/${id}`}>{t('back')}</Link>
      </div>
      <Card>
        <h1 className="text-center text-2xl font-bold">{shop?.shop_name}</h1>
        <p className="text-center">{t('statement')}: <strong>{s.customer.name}</strong> <span className="num">{s.customer.phone}</span></p>
        <Line label={t('opening')}><Kg value={s.openingKg} /></Line>
        <table className="stack w-full">
          <thead>
            <tr className="text-sm text-stone-500">
              {(['date', 'receipt', 'type', 'change', 'balance'] as const).map((w) => (
                <th key={w} className="p-1 text-start font-medium">{t(w)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.rows.map((r) => (
              <tr key={r.id} className="border-t border-stone-200">
                <td className="p-1" data-label={t('date')}><span className="num">{r.date}</span></td>
                <td className="p-1" data-label={t('receipt')}><span className="num">{r.receiptNo}</span></td>
                <td className="p-1" data-label={t('type')}>{t(`t_${r.type}`)}</td>
                <td className="p-1" data-label={t('change')}><Kg value={r.deltaKg} /></td>
                <td className="p-1 font-semibold" data-label={t('balance')}><Kg value={r.balanceKg} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <Line label={t('wallet')} strong><Kg value={closing} man /></Line>
      </Card>
    </div>
  );
}
