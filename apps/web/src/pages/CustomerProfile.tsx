import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { api, type Customer } from '../api';
import { PageLoader } from '../components/Chakki';
import { useConfirm } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { Chips, DataTable, PageHeader, Pager, SearchBox, usePaged, type Column } from '../components/kit';
import { useI18n } from '../i18n';
import { printReceipt } from '../print';
import { sendReceipt } from '../whatsapp';
import { Button, Card, ErrorNote, Field, Kg } from '../ui';
import { CustomerForm } from './Customers';
import { useVoid, type EntryKind } from './useVoid';

interface Row {
  id: number;
  date: string;
  type: 'deposit' | 'safai_fee_wallet' | 'issue' | 'withdrawal' | 'pisai_wallet' | 'void';
  receiptNo: string | null;
  refTable: 'deposits' | 'issues' | 'withdrawals' | 'pisai_jobs';
  refId: number;
  deltaKg: string;
  balanceKg: string;
}

/** The names the receipt, correction and cancel routes use. */
const kindOf = (table: Row['refTable']): EntryKind => (table === 'pisai_jobs' ? 'pisai' : table);

export function CustomerProfile() {
  const { t } = useI18n();
  const { id } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  // The customers list opens this page with the edit form already shown.
  const [editing, setEditing] = useState(useSearchParams()[0].get('edit') === '1');
  const data = useQuery({
    queryKey: ['statement', id],
    queryFn: () => api<{ customer: Customer; rows: Row[] }>(`/customers/${id}/statement`),
  });
  const voiding = useVoid();
  const [type, setType] = useState<'all' | Row['type']>('all');
  const [receipt, setReceipt] = useState('');
  const [range, setRange] = useState({ from: '', to: '' });
  const wanted = receipt.trim().toLowerCase();
  // Newest first, then whatever the filters leave.
  const found = [...(data.data?.rows ?? [])].reverse().filter(
    (r) =>
      (type === 'all' || r.type === type) &&
      (!wanted || (r.receiptNo ?? '').toLowerCase().includes(wanted)) &&
      (!range.from || r.date >= range.from) &&
      (!range.to || r.date <= range.to),
  );
  const paged = usePaged(found, 10, `${type}|${wanted}|${range.from}|${range.to}`);
  const manage = useMutation({
    mutationFn: (action: 'archive' | 'unarchive' | 'delete') =>
      action === 'delete'
        ? api(`/customers/${id}`, { method: 'DELETE' })
        : api(`/customers/${id}/${action}`, { method: 'POST' }),
    onSuccess: (_r, action) => action === 'delete' && navigate('/customers'),
  });

  if (!data.data) return data.error ? <ErrorNote error={data.error} /> : <PageLoader />;
  const { customer, rows } = data.data;
  // An entry that has a "void" row is cancelled: no more actions on any of its rows.
  const cancelled = new Set(rows.filter((r) => r.type === 'void').map((r) => `${r.refTable}:${r.refId}`));
  const isOpen = (row: Row) => row.type !== 'void' && !cancelled.has(`${row.refTable}:${row.refId}`);
  const action = 'flex items-center justify-center gap-2 rounded-2xl px-4 py-4 text-center text-lg font-semibold text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg';
  const small = 'rounded-lg border border-[#e0d5ba] bg-white px-2 py-1 text-sm hover:bg-[#fbf1d6]';

  const columns: Column<Row>[] = [
    { head: t('date'), cell: (row) => <span className="num">{row.date}</span> },
    { head: t('receipt'), cell: (row) => <span className="num">{row.receiptNo}</span> },
    { head: t('type'), cell: (row) => t(`t_${row.type}`) },
    { head: t('change'), cell: (row) => <span className={row.deltaKg.startsWith('-') ? 'text-[#8c1f0f]' : 'text-[#14532d]'}><Kg value={row.deltaKg} /></span> },
    { head: t('balance'), cell: (row) => <strong><Kg value={row.balanceKg} /></strong> },
    {
      head: '',
      cell: (row) =>
        row.type !== 'void' && row.type !== 'safai_fee_wallet' && (
          <span className="flex flex-wrap justify-end gap-1">
            <button type="button" className={small} onClick={() => printReceipt(kindOf(row.refTable), row.refId)}>{t('printShort')}</button>
            <button type="button" className={small} onClick={() => void sendReceipt(kindOf(row.refTable), row.refId)}>{t('whatsapp')}</button>
            {isOpen(row) && (
              <>
                <Link className={small} to={`/correct/${kindOf(row.refTable)}/${row.refId}`}>{t('correct')}</Link>
                <button type="button" className={`${small} text-red-700`} onClick={() => voiding.ask(kindOf(row.refTable), row.refId)}>{t('voidEntry')}</button>
              </>
            )}
          </span>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader icon="people" title={customer.name} hint={<><span className="num">{customer.phone}</span> {customer.address}</>}>
        <Button onClick={() => navigate('statement')}>{t('statement')}</Button>
        <Button onClick={() => setEditing(true)}>{t('edit')}</Button>
        <Button onClick={() => manage.mutate(customer.archivedAt ? 'unarchive' : 'archive')}>
          {t(customer.archivedAt ? 'unarchive' : 'archive')}
        </Button>
        {rows.length === 0 && (
          <Button
            tone="danger"
            onClick={async () => (await confirm({ title: t('remove'), message: t('confirmRemove'), confirm: t('remove'), danger: true })) !== null && manage.mutate('delete')}
          >
            {t('remove')}
          </Button>
        )}
      </PageHeader>
      <section className="rise flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-gradient-to-br from-[#163a31] to-[#0d241f] p-5 text-[#f6f1e2] shadow-lg">
        <span className="text-lg text-[#cfe0d6]">{t('wallet')}</span>
        <span className="text-4xl font-bold"><Kg value={customer.walletKg} man /></span>
      </section>
      {editing && <CustomerForm customer={customer} onSaved={() => setEditing(false)} onCancel={() => setEditing(false)} />}
      <ErrorNote error={manage.error ?? voiding.error} />
      {!customer.archivedAt && (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Link to="deposit" className={`${action} bg-gradient-to-br from-[#24574a] to-[#153a31]`}><Icon name="in" />{t('newDeposit')}</Link>
          <Link to="issue" className={`${action} bg-gradient-to-br from-[#a8690f] to-[#7c4a05]`}><Icon name="atta" />{t('issueAtta')}</Link>
          <Link to="grind" className={`${action} bg-gradient-to-br from-[#2f5f78] to-[#1d3d50]`}><Icon name="grind" />{t('grindOwn')}</Link>
          <Link to="return" className={`${action} bg-gradient-to-br from-[#57534e] to-[#33302c]`}><Icon name="back" />{t('returnWheat')}</Link>
        </div>
      )}
      <Card className="space-y-3">
        <h2 className="text-xl font-bold">{t('history')}</h2>
        {rows.length > 0 && (
          <>
            <Chips
              label={t('type')}
              value={type}
              onChange={setType}
              options={[['all', t('allOnes')], ['deposit', t('t_deposit')], ['issue', t('t_issue')], ['withdrawal', t('t_withdrawal')], ['pisai_wallet', t('grindShort')], ['void', t('t_void')]]}
            />
            <div className="flex flex-wrap items-end gap-2">
              <SearchBox value={receipt} onChange={setReceipt} placeholder={t('searchReceipt')} />
              <Field type="date" label={t('from')} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
              <Field type="date" label={t('to')} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
            </div>
          </>
        )}
        <DataTable
          columns={columns}
          rows={paged.rows}
          rowKey={(row) => row.id}
          rowClass={(row) => (isOpen(row) ? '' : 'text-stone-400')}
          empty={rows.length === 0 ? t('noHistory') : t('noMatch')}
        />
        <Pager paged={paged} />
      </Card>
    </div>
  );
}
