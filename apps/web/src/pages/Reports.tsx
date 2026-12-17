import { useMutation, useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link, NavLink, useParams } from 'react-router';
import { api } from '../api';
import { useI18n, isWord, type Word } from '../i18n';
import { Button, Card, ErrorNote, Field, Kg, Line, Rs } from '../ui';
import { CloseDay, useDayReport } from './CloseDay';

const TABS = ['daily', 'balances', 'wastage', 'stock', 'audit'] as const;

function Table({ head, children }: { head: Word[]; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <table className="w-full">
      <thead>
        <tr className="text-sm text-stone-500">
          {head.map((w) => <th key={w} className="p-1 text-start font-medium">{t(w)}</th>)}
        </tr>
      </thead>
      <tbody className="[&_td]:p-1 [&_tr]:border-t [&_tr]:border-stone-100">{children}</tbody>
    </table>
  );
}

const when = (iso: string) => (
  <span className="num">{new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', dateStyle: 'short', timeStyle: 'short' })}</span>
);

function Daily() {
  const { t } = useI18n();
  const [date, setDate] = useState('');
  const report = useDayReport(date);
  const s = report.data?.totals;
  return (
    <div className="space-y-3">
      <div className="max-w-60 print:hidden">
        <Field type="date" label={t('date')} value={date || (s?.date ?? '')} onChange={(e) => setDate(e.target.value)} />
      </div>
      <ErrorNote error={report.error} />
      {s && (
        <Card>
          <h2 className="mb-2 text-xl font-bold">{t('t_daily')} <span className="num">{s.date}</span></h2>
          <Line label={t('depositsToday')}><Kg value={s.depositsKg} /></Line>
          <Line label={t('attaToday')}><Kg value={s.attaKg} /></Line>
          <Line label={t('returnedToday')}><Kg value={s.returnedKg} /></Line>
          <Line label={t('pisaiToday')}><Kg value={s.pisaiKg} /></Line>
          <Line label={t('kachraToday')}><Kg value={s.kachraKg} /></Line>
          <hr className="my-2 border-stone-200" />
          {(Object.keys(s.cashBySource) as (keyof typeof s.cashBySource)[]).map((source) => (
            <Line key={source} label={t(`c_${source}`)}><Rs value={s.cashBySource[source]} /></Line>
          ))}
          <Line label={t('cashTotal')} strong><Rs value={s.cash} /></Line>
          <CloseDay report={report.data!} />
        </Card>
      )}
    </div>
  );
}

function Balances() {
  const { t } = useI18n();
  const data = useQuery({
    queryKey: ['balances'],
    queryFn: () => api<{ totalKg: string; customers: { id: number; name: string; phone: string | null; walletKg: string }[] }>('/reports/wheat-balances'),
  });
  return (
    <Card>
      <ErrorNote error={data.error} />
      {data.data && (
        <>
          <Line label={t('heldTotal')} strong><Kg value={data.data.totalKg} man /></Line>
          <Table head={['name', 'phone', 'wallet']}>
            {data.data.customers.map((c) => (
              <tr key={c.id}>
                <td><Link className="underline" to={`/customers/${c.id}`}>{c.name}</Link></td>
                <td><span className="num">{c.phone}</span></td>
                <td><Kg value={c.walletKg} /></td>
              </tr>
            ))}
          </Table>
        </>
      )}
    </Card>
  );
}

interface Wastage { grossKg: string; kachraKg: string; pct: string }

function WastageTab() {
  const { t } = useI18n();
  const [range, setRange] = useState({ from: '', to: '' });
  const query = new URLSearchParams(Object.entries(range).filter(([, v]) => v !== '')).toString();
  const data = useQuery({
    queryKey: ['wastage', query],
    queryFn: () =>
      api<{ months: (Wastage & { month: string })[]; customers: (Wastage & { customerId: number | null; name: string | null })[] }>(
        `/reports/wastage?${query}`,
      ),
  });
  const figures = (row: Wastage) => (
    <>
      <td><Kg value={row.grossKg} /></td>
      <td><Kg value={row.kachraKg} /></td>
      <td><span className="num font-semibold">{row.pct}%</span></td>
    </>
  );
  return (
    <div className="space-y-3">
      <div className="grid max-w-md grid-cols-2 gap-3 print:hidden">
        <Field type="date" label={t('from')} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
        <Field type="date" label={t('to')} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
      </div>
      <p className="text-sm text-stone-600">{t('wastageNote')}</p>
      <ErrorNote error={data.error} />
      <Card>
        <h2 className="text-xl font-bold">{t('byMonth')}</h2>
        <Table head={['month', 'grossKg', 'kachraKg', 'pct']}>
          {data.data?.months.map((m) => (
            <tr key={m.month}><td><span className="num">{m.month}</span></td>{figures(m)}</tr>
          ))}
        </Table>
      </Card>
      <Card>
        <h2 className="text-xl font-bold">{t('byCustomer')}</h2>
        <Table head={['name', 'grossKg', 'kachraKg', 'pct']}>
          {data.data?.customers.map((c) => (
            <tr key={c.customerId ?? 'walkin'}><td>{c.name ?? t('pisai')}</td>{figures(c)}</tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}

function Stock() {
  const { t } = useI18n();
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const data = useQuery({
    queryKey: ['stock'],
    queryFn: () =>
      api<{ expectedKg: string; history: { id: number; createdAt: string; countedKg: string; expectedKg: string; differenceKg: string; note: string | null }[] }>(
        '/reports/stock-check',
      ),
  });
  const save = useMutation({
    mutationFn: () => api('/reports/stock-check', { body: { countedKg: counted.trim(), ...(note.trim() ? { note: note.trim() } : {}) } }),
    onSuccess: () => {
      setCounted('');
      setNote('');
    },
  });
  return (
    <div className="space-y-3">
      <Card>
        {data.data && <Line label={t('heldTotal')} strong><Kg value={data.data.expectedKg} man /></Line>}
        <form
          className="mt-3 grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Field label={t('counted')} inputMode="decimal" required pattern="\d{1,8}(\.\d{1,3})?" value={counted} onChange={(e) => setCounted(e.target.value)} />
          <Field label={t('notes')} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="space-y-2 sm:col-span-2">
            <ErrorNote error={save.error ?? data.error} />
            <Button type="submit" tone="primary" disabled={save.isPending}>{t('save')}</Button>
          </div>
        </form>
      </Card>
      <Card className="overflow-x-auto">
        <Table head={['date', 'counted', 'expected', 'difference', 'notes']}>
          {data.data?.history.map((h) => (
            <tr key={h.id}>
              <td>{when(h.createdAt)}</td>
              <td><Kg value={h.countedKg} /></td>
              <td><Kg value={h.expectedKg} /></td>
              <td className={h.differenceKg.startsWith('-') ? 'font-semibold text-red-700' : 'font-semibold'}><Kg value={h.differenceKg} /></td>
              <td>{h.note}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}

interface AuditRow {
  id: number;
  createdAt: string;
  action: string;
  tableName: string;
  recordId: number | null;
  oldJson: unknown;
  newJson: unknown;
  reason: string | null;
}

const AUDITED = ['deposits', 'issues', 'withdrawals', 'pisai_jobs', 'customers', 'rates', 'settings', 'day_closings', 'stock', 'users'];

function Audit() {
  const { t } = useI18n();
  const [table, setTable] = useState('');
  // Ids of the first row of each "older" page, so Back works.
  const [pages, setPages] = useState<number[]>([]);
  const before = pages.at(-1);
  const data = useQuery({
    queryKey: ['audit', table, before],
    queryFn: () =>
      api<AuditRow[]>(`/audit?${new URLSearchParams({ ...(table ? { table } : {}), ...(before ? { before: String(before) } : {}) })}`),
  });
  const label = (name: string) => (isWord(`a_${name}`) ? t(`a_${name}` as Word) : name);
  return (
    <div className="space-y-3">
      <select
        className="rounded-lg border border-stone-300 bg-white px-3 py-2"
        value={table}
        onChange={(e) => {
          setTable(e.target.value);
          setPages([]);
        }}
      >
        <option value="">{t('everything')}</option>
        {AUDITED.map((name) => <option key={name} value={name}>{label(name)}</option>)}
      </select>
      <ErrorNote error={data.error} />
      <Card className="divide-y divide-stone-100">
        {data.data?.map((row) => (
          <details key={row.id} className="py-2">
            <summary className="cursor-pointer">
              {when(row.createdAt)} <span className="mx-2 font-semibold">{label(row.action)}</span>
              {label(row.tableName)} {row.recordId !== null && <span className="num">#{row.recordId}</span>}
              {row.reason && <span className="ms-2 text-stone-600">({row.reason})</span>}
            </summary>
            <pre dir="ltr" className="mt-1 overflow-x-auto rounded bg-stone-50 p-2 text-xs">
              {JSON.stringify({ old: row.oldJson ?? undefined, new: row.newJson ?? undefined }, null, 2)}
            </pre>
          </details>
        ))}
      </Card>
      <div className="flex gap-2">
        {pages.length > 0 && <Button onClick={() => setPages(pages.slice(0, -1))}>{t('newer')}</Button>}
        {data.data?.length === 50 && <Button onClick={() => setPages([...pages, data.data!.at(-1)!.id])}>{t('older')}</Button>}
      </div>
    </div>
  );
}

const VIEWS = { daily: Daily, balances: Balances, wastage: WastageTab, stock: Stock, audit: Audit };

export function Reports() {
  const { t } = useI18n();
  const tab = TABS.find((name) => name === useParams().tab) ?? 'daily';
  const View = VIEWS[tab];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1 print:hidden">
        {TABS.map((name) => (
          <NavLink
            key={name}
            to={`/reports/${name}`}
            className={`rounded-lg px-3 py-1.5 font-semibold ${tab === name ? 'bg-stone-800 text-white' : 'border border-stone-300 bg-white'}`}
          >
            {t(`t_${name}`)}
          </NavLink>
        ))}
        <span className="flex-1" />
        {tab !== 'audit' && <Button onClick={() => window.print()}>{t('printPage')}</Button>}
      </div>
      <View />
    </div>
  );
}
