import { D } from '@chakki/calc';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../api';
import { PageLoader } from '../components/Chakki';
import { shopDay } from '../components/dates';
import { Chips, DataTable, PageHeader, Pager, SearchBox, usePaged, type Column } from '../components/kit';
import { useI18n } from '../i18n';
import { Card, ErrorNote, Rs } from '../ui';
import { CloseDay, useDayReport } from './CloseDay';

type Source = 'safai_fee' | 'issue_cash' | 'pisai' | 'void';
interface Entry {
  id: number;
  createdAt: string;
  source: Source;
  amount: string;
  receiptNo: string | null;
}
interface Register {
  date: string;
  total: string;
  entries: Entry[];
}

const SOURCES: Source[] = ['safai_fee', 'issue_cash', 'pisai', 'void'];

export function Cash() {
  const { t } = useI18n();
  const [date, setDate] = useState(''); // empty = today
  const [source, setSource] = useState<'all' | Source>('all');
  const [receipt, setReceipt] = useState('');
  const register = useQuery({
    queryKey: ['cash', date],
    queryFn: () => api<Register>(date ? `/cash/today?date=${date}` : '/cash/today'),
  });
  const data = register.data;
  const day = useDayReport(date).data;
  const wanted = receipt.trim().toLowerCase();
  const found = (data?.entries ?? []).filter(
    (e) => (source === 'all' || e.source === source) && (!wanted || (e.receiptNo ?? '').toLowerCase().includes(wanted)),
  );
  const paged = usePaged(found, 15, `${date}|${source}|${wanted}`);
  const sumOf = (s: Source) =>
    (data?.entries ?? []).filter((e) => e.source === s).reduce((sum, e) => sum.plus(e.amount), new D(0)).toFixed(2);

  const columns: Column<Entry>[] = [
    {
      head: t('date'),
      cell: (e) => (
        <span className="num">
          {new Date(e.createdAt).toLocaleTimeString('en-GB', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit' })}
        </span>
      ),
    },
    { head: t('receipt'), cell: (e) => <span className="num">{e.receiptNo}</span> },
    { head: t('type'), cell: (e) => t(`c_${e.source}`) },
    { head: t('cash'), className: 'text-end', cell: (e) => <strong><Rs value={e.amount} /></strong> },
  ];

  return (
    <div className="space-y-4">
      <PageHeader icon="cash" title={t('cashRegister')}>
        <Chips
          label={t('date')}
          value={date === shopDay(-1) ? 'yesterday' : !date || date === shopDay() ? 'today' : 'other'}
          onChange={(v) => setDate(v === 'yesterday' ? shopDay(-1) : '')}
          options={[['today', t('today')], ['yesterday', t('yesterday')]]}
        />
        <input
          type="date"
          aria-label={t('date')}
          value={date || (data?.date ?? '')}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-xl border border-[#e0d5ba] bg-white px-3 py-1.5"
        />
      </PageHeader>
      <ErrorNote error={register.error} />
      {!data && !register.error && <PageLoader />}
      {data && (
        <>
          <section className="rise flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#e0a526] bg-gradient-to-br from-[#ffe9ad] to-[#f8cf63] p-5 text-[#2b1d00] shadow-md">
            <span className="text-lg font-semibold">{t('cashTotal')}</span>
            <span className="text-4xl font-bold"><Rs value={data.total} /></span>
          </section>
          {/* Each tile is also the filter for its kind of cash. */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {SOURCES.map((s, i) => (
              <button
                key={s}
                type="button"
                aria-pressed={source === s}
                onClick={() => setSource(source === s ? 'all' : s)}
                style={{ animationDelay: `${i * 60}ms` }}
                className={`rise rounded-2xl border p-3 text-start shadow-sm transition hover:-translate-y-0.5 ${
                  source === s ? 'border-[#1f4a3e] bg-[#e6f0ea]' : 'border-[#e7dcc3] bg-[#fffdf7]'
                }`}
              >
                <span className="block text-sm text-stone-600">{t(`c_${s}`)}</span>
                <span className="text-xl font-bold"><Rs value={sumOf(s)} /></span>
              </button>
            ))}
          </div>
          <Card className="space-y-3">
            <div className="flex">
              <SearchBox value={receipt} onChange={setReceipt} placeholder={t('searchReceipt')} />
            </div>
            <DataTable columns={columns} rows={paged.rows} rowKey={(e) => e.id} empty={data.entries.length === 0 ? t('noCash') : t('noMatch')} />
            <Pager paged={paged} />
          </Card>
        </>
      )}
      {day && <CloseDay report={day} />}
    </div>
  );
}
