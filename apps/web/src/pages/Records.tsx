import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api';
import { PageLoader } from '../components/Chakki';
import { downloadCsv } from '../components/csv';
import { monthRange, shopDay } from '../components/dates';
import { Chips, DataTable, PageHeader, Pager, SearchBox, usePaged, type Column } from '../components/kit';
import { useI18n } from '../i18n';
import { printReceipt } from '../print';
import { Button, Card, ErrorNote, Field, Kg, Rs } from '../ui';
import { sendReceipt } from '../whatsapp';
import { useVoid, type EntryKind } from './useVoid';

interface Row {
  kind: EntryKind;
  id: number;
  receiptNo: string;
  status: 'active' | 'void';
  date: string;
  customerId: number | null;
  name: string | null;
  kg: string;
  cash: string;
  fromWallet: boolean;
}

type Span = 'today' | 'thisMonth' | 'lastMonth' | 'all' | 'custom';

const KIND_WORD = { deposits: 't_deposit', issues: 't_issue', withdrawals: 't_withdrawal', pisai: 'grinding' } as const;

/** Every entry of every kind: the place to find an old one and correct or cancel it. */
export function Records() {
  const { t } = useI18n();
  const voiding = useVoid();
  const [kind, setKind] = useState<'all' | EntryKind>('all');
  const [status, setStatus] = useState<'all' | Row['status']>('all');
  const [text, setText] = useState('');
  const [range, setRange] = useState(monthRange('thisMonth'));
  const query = new URLSearchParams({
    ...(range.from ? { from: range.from } : {}),
    ...(range.to ? { to: range.to } : {}),
    ...(kind !== 'all' ? { kind } : {}),
    ...(text.trim() ? { q: text.trim() } : {}),
  }).toString();
  const log = useQuery({
    queryKey: ['entry-log', query],
    queryFn: () => api<{ rows: Row[]; limit: number; truncated: boolean }>(`/entry-log?${query}`),
    placeholderData: (previous) => previous,
  });
  const found = (log.data?.rows ?? []).filter((r) => status === 'all' || r.status === status);
  const paged = usePaged(found, 15, `${query}|${status}`);

  const span: Span =
    range.from === shopDay() && range.to === shopDay() ? 'today'
      : (['thisMonth', 'lastMonth', 'all'] as const).find((r) => monthRange(r).from === range.from && monthRange(r).to === range.to) ?? 'custom';
  const pick = (value: Span) => {
    if (value === 'today') setRange({ from: shopDay(), to: shopDay() });
    else if (value !== 'custom') setRange(monthRange(value));
  };

  const small = 'rounded-lg border border-[#e0d5ba] bg-white px-2 py-1 text-sm hover:bg-[#fbf1d6]';
  const columns: Column<Row>[] = [
    { head: t('date'), cell: (r) => <span className="num">{r.date}</span> },
    { head: t('receipt'), cell: (r) => <span className="num">{r.receiptNo}</span> },
    { head: t('type'), cell: (r) => (r.fromWallet ? t('t_pisai_wallet') : t(KIND_WORD[r.kind])) },
    {
      head: t('name'),
      cell: (r) => (r.customerId ? <Link className="font-semibold underline" to={`/customers/${r.customerId}`}>{r.name}</Link> : r.name),
    },
    { head: t('weight'), cell: (r) => <Kg value={r.kg} /> },
    { head: t('cash'), cell: (r) => <Rs value={r.cash} /> },
    {
      head: '',
      cell: (r) => (
        <span className="flex flex-wrap justify-end gap-1">
          <button type="button" className={small} onClick={() => printReceipt(r.kind, r.id)}>{t('printShort')}</button>
          <button type="button" className={small} onClick={() => void sendReceipt(r.kind, r.id)}>{t('whatsapp')}</button>
          {r.status === 'active' && (
            <>
              <Link className={small} to={`/correct/${r.kind}/${r.id}`}>{t('correct')}</Link>
              <button type="button" className={`${small} text-red-700`} onClick={() => voiding.ask(r.kind, r.id)}>{t('voidEntry')}</button>
            </>
          )}
        </span>
      ),
    },
  ];

  const exportCsv = () =>
    downloadCsv(
      `records-${range.from || 'all'}-${range.to || 'all'}`,
      [t('date'), t('receipt'), t('type'), t('name'), `${t('weight')} (kg)`, `${t('cash')} (Rs)`, t('t_void')],
      found.map((r) => [r.date, r.receiptNo, r.fromWallet ? t('t_pisai_wallet') : t(KIND_WORD[r.kind]), r.name, r.kg, r.cash, r.status === 'void' ? t('t_void') : '']),
    );

  return (
    <div className="space-y-4">
      <PageHeader icon="receipt" title={t('records')} hint={t('recordsHint')}>
        <Button onClick={exportCsv} disabled={found.length === 0}>{t('exportCsv')}</Button>
      </PageHeader>
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={text} onChange={setText} placeholder={t('searchRecords')} />
          <Chips
            label={t('type')}
            value={kind}
            onChange={setKind}
            options={[['all', t('allOnes')], ['deposits', t('t_deposit')], ['issues', t('t_issue')], ['withdrawals', t('t_withdrawal')], ['pisai', t('grinding')]]}
          />
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Chips
            label={t('date')}
            value={span}
            onChange={pick}
            options={[['today', t('today')], ['thisMonth', t('thisMonth')], ['lastMonth', t('lastMonth')], ['all', t('allTime')]]}
          />
          <Chips label={t('filter')} value={status} onChange={setStatus} options={[['all', t('allOnes')], ['active', t('activeOnes')], ['void', t('t_void')]]} />
        </div>
        <div className="grid max-w-md grid-cols-2 gap-3 print:hidden">
          <Field type="date" label={t('from')} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
          <Field type="date" label={t('to')} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
        </div>
      </Card>
      <ErrorNote error={log.error ?? voiding.error} />
      {log.isPending && <PageLoader />}
      {log.data?.truncated && <p className="rounded-xl bg-yellow-100 p-3 text-sm font-semibold">{t('logLimit')}</p>}
      {log.data && (
        <Card className="space-y-2">
          <DataTable
            columns={columns}
            rows={paged.rows}
            rowKey={(r) => `${r.kind}${r.id}`}
            rowClass={(r) => (r.status === 'void' ? 'text-stone-400 line-through' : '')}
            empty={t('noMatch')}
          />
          <Pager paged={paged} />
        </Card>
      )}
    </div>
  );
}
