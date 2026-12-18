import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, NavLink, useParams } from 'react-router';
import { api } from '../api';
import { PageLoader } from '../components/Chakki';
import { downloadCsv } from '../components/csv';
import { monthRange, shopDay, type Range } from '../components/dates';
import { Icon, type IconName } from '../components/Icon';
import { Chips, DataTable, PageHeader, Pager, SearchBox, usePaged, type Column } from '../components/kit';
import { useI18n, isWord, type Word } from '../i18n';
import { Button, Card, ErrorNote, Field, Kg, Line, Rs } from '../ui';
import { CloseDay, useDayReport } from './CloseDay';

const TABS = ['daily', 'balances', 'wastage', 'stock', 'audit'] as const;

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
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <Chips
          label={t('date')}
          value={date === shopDay(-1) ? 'yesterday' : !date || date === shopDay() ? 'today' : 'other'}
          onChange={(v) => setDate(v === 'yesterday' ? shopDay(-1) : '')}
          options={[['today', t('today')], ['yesterday', t('yesterday')]]}
        />
        <Field type="date" label={t('date')} value={date || (s?.date ?? '')} onChange={(e) => setDate(e.target.value)} />
      </div>
      <ErrorNote error={report.error} />
      {!s && !report.error && <PageLoader />}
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

interface Balance { id: number; name: string; phone: string | null; walletKg: string }

function Balances() {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const data = useQuery({
    queryKey: ['balances'],
    queryFn: () => api<{ totalKg: string; customers: Balance[] }>('/reports/wheat-balances'),
  });
  const wanted = text.trim().toLowerCase();
  const paged = usePaged(
    (data.data?.customers ?? []).filter((c) => `${c.name} ${c.phone ?? ''}`.toLowerCase().includes(wanted)),
    15,
    wanted,
  );
  return (
    <Card className="space-y-3">
      <ErrorNote error={data.error} />
      {!data.data && !data.error && <PageLoader />}
      {data.data && (
        <>
          <Line label={t('heldTotal')} strong><Kg value={data.data.totalKg} man /></Line>
          <div className="flex flex-wrap gap-2">
            <SearchBox value={text} onChange={setText} placeholder={t('search')} />
            <Button
              onClick={() => downloadCsv('wheat-balances', [t('name'), t('phone'), `${t('wallet')} (kg)`], data.data!.customers.map((c) => [c.name, c.phone, c.walletKg]))}
            >
              {t('exportCsv')}
            </Button>
          </div>
          <DataTable
            columns={[
              { head: t('name'), cell: (c) => <Link className="font-semibold underline" to={`/customers/${c.id}`}>{c.name}</Link> },
              { head: t('phone'), cell: (c) => <span className="num">{c.phone}</span> },
              { head: t('wallet'), cell: (c) => <Kg value={c.walletKg} /> },
            ]}
            rows={paged.rows}
            rowKey={(c) => c.id}
            empty={t('noMatch')}
          />
          <Pager paged={paged} />
        </>
      )}
    </Card>
  );
}

interface Wastage { grossKg: string; kachraKg: string; pct: string }
type MonthRow = Wastage & { month: string };
type CustomerRow = Wastage & { customerId: number | null; name: string | null };

function WastageTab() {
  const { t } = useI18n();
  const [range, setRange] = useState({ from: '', to: '' });
  const [text, setText] = useState('');
  const query = new URLSearchParams(Object.entries(range).filter(([, v]) => v !== '')).toString();
  const data = useQuery({
    queryKey: ['wastage', query],
    queryFn: () => api<{ months: MonthRow[]; customers: CustomerRow[] }>(`/reports/wastage?${query}`),
  });
  const wanted = text.trim().toLowerCase();
  const months = usePaged(data.data?.months ?? [], 12, query);
  const people = usePaged(
    (data.data?.customers ?? []).filter((c) => (c.name ?? t('pisai')).toLowerCase().includes(wanted)),
    10,
    `${query}|${wanted}`,
  );
  const figures: Column<Wastage>[] = [
    { head: t('grossKg'), cell: (row) => <Kg value={row.grossKg} /> },
    { head: t('kachraKg'), cell: (row) => <Kg value={row.kachraKg} /> },
    { head: t('pct'), cell: (row) => <strong className="num">{row.pct}%</strong> },
  ];
  return (
    <div className="space-y-3">
      <Chips
        label={t('filter')}
        value={(['all', 'thisMonth', 'lastMonth'] as const).find((r) => monthRange(r).from === range.from && monthRange(r).to === range.to) ?? ('custom' as Range)}
        onChange={(r) => setRange(monthRange(r))}
        options={[['all', t('allTime')], ['thisMonth', t('thisMonth')], ['lastMonth', t('lastMonth')]]}
      />
      <div className="grid max-w-md grid-cols-2 gap-3 print:hidden">
        <Field type="date" label={t('from')} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
        <Field type="date" label={t('to')} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
      </div>
      <p className="text-sm text-stone-600">{t('wastageNote')}</p>
      <ErrorNote error={data.error} />
      {!data.data && !data.error && <PageLoader />}
      <Card>
        <h2 className="text-xl font-bold">{t('byMonth')}</h2>
        <DataTable
          columns={[{ head: t('month'), cell: (m: MonthRow) => <span className="num">{m.month}</span> }, ...figures]}
          rows={months.rows}
          rowKey={(m) => m.month}
          empty={t('noHistory')}
        />
        <Pager paged={months} />
      </Card>
      <Card className="space-y-3">
        <h2 className="text-xl font-bold">{t('byCustomer')}</h2>
        <div className="flex"><SearchBox value={text} onChange={setText} placeholder={t('searchName')} /></div>
        <DataTable
          columns={[{ head: t('name'), cell: (c: CustomerRow) => c.name ?? t('pisai') }, ...figures]}
          rows={people.rows}
          rowKey={(c) => c.customerId ?? 'walkin'}
          empty={t('noMatch')}
        />
        <Pager paged={people} />
      </Card>
    </div>
  );
}

interface Count { id: number; createdAt: string; countedKg: string; expectedKg: string; differenceKg: string; note: string | null }

function Stock() {
  const { t } = useI18n();
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const data = useQuery({
    queryKey: ['stock'],
    queryFn: () => api<{ expectedKg: string; history: Count[] }>('/reports/stock-check'),
  });
  const save = useMutation({
    mutationFn: () => api('/reports/stock-check', { body: { countedKg: counted.trim(), ...(note.trim() ? { note: note.trim() } : {}) } }),
    onSuccess: () => {
      setCounted('');
      setNote('');
    },
  });
  const paged = usePaged(data.data?.history ?? [], 10);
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
      <Card>
        <DataTable
          columns={[
            { head: t('date'), cell: (h) => when(h.createdAt) },
            { head: t('counted'), cell: (h) => <Kg value={h.countedKg} /> },
            { head: t('expected'), cell: (h) => <Kg value={h.expectedKg} /> },
            { head: t('difference'), cell: (h) => <strong className={h.differenceKg.startsWith('-') ? 'text-red-700' : ''}><Kg value={h.differenceKg} /></strong> },
            { head: t('notes'), cell: (h) => h.note },
          ]}
          rows={paged.rows}
          rowKey={(h) => h.id}
          empty={t('noHistory')}
        />
        <Pager paged={paged} />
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
      <Chips
        label={t('filter')}
        value={table}
        onChange={(v) => {
          setTable(v);
          setPages([]);
        }}
        options={[['', t('everything')], ...AUDITED.map((name) => [name, label(name)] as const)]}
      />
      <ErrorNote error={data.error} />
      <Card className="divide-y divide-stone-100">
        {data.data?.map((row) => (
          <details key={row.id} className="rounded-lg px-1 py-2 transition-colors open:bg-[#fbf5e2]">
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
const TAB_ICONS: Record<(typeof TABS)[number], IconName> = { daily: 'receipt', balances: 'bank', wastage: 'dust', stock: 'in', audit: 'search' };

export function Reports() {
  const { t } = useI18n();
  const tab = TABS.find((name) => name === useParams().tab) ?? 'daily';
  const View = VIEWS[tab];
  return (
    <div className="space-y-3">
      <PageHeader icon="chart" title={t('reports')}>
        {tab !== 'audit' && <Button onClick={() => window.print()}>{t('printPage')}</Button>}
      </PageHeader>
      <div className="flex gap-1 overflow-x-auto rounded-2xl bg-[#ece4d0] p-1 print:hidden">
        {TABS.map((name) => (
          <NavLink
            key={name}
            to={`/reports/${name}`}
            className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition ${
              tab === name ? 'bg-[#1f4a3e] text-white shadow' : 'text-stone-600 hover:bg-white/70'
            }`}
          >
            <Icon name={TAB_ICONS[name]} className="size-4" />
            {t(`t_${name}`)}
          </NavLink>
        ))}
      </div>
      <View />
    </div>
  );
}
