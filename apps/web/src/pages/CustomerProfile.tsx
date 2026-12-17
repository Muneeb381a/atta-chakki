import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, type Customer } from '../api';
import { useI18n, type Word } from '../i18n';
import { printReceipt } from '../print';
import { sendReceipt } from '../whatsapp';
import { Button, Card, ErrorNote, Kg } from '../ui';
import { CustomerForm } from './Customers';
import { useVoid } from './useVoid';

interface Row {
  id: number;
  date: string;
  type: 'deposit' | 'safai_fee_wallet' | 'issue' | 'withdrawal' | 'void';
  receiptNo: string | null;
  refTable: 'deposits' | 'issues' | 'withdrawals';
  refId: number;
  deltaKg: string;
  balanceKg: string;
}

export function CustomerProfile() {
  const { t } = useI18n();
  const { id } = useParams();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const data = useQuery({
    queryKey: ['statement', id],
    queryFn: () => api<{ customer: Customer; rows: Row[] }>(`/customers/${id}/statement`),
  });
  const voiding = useVoid();
  const manage = useMutation({
    mutationFn: (action: 'archive' | 'unarchive' | 'delete') =>
      action === 'delete'
        ? api(`/customers/${id}`, { method: 'DELETE' })
        : api(`/customers/${id}/${action}`, { method: 'POST' }),
    onSuccess: (_r, action) => action === 'delete' && navigate('/customers'),
  });

  if (!data.data) return data.error ? <ErrorNote error={data.error} /> : <p>{t('loading')}</p>;
  const { customer, rows } = data.data;
  // An entry that has a "void" row is cancelled: no more actions on any of its rows.
  const cancelled = new Set(rows.filter((r) => r.type === 'void').map((r) => `${r.refTable}:${r.refId}`));
  const action = 'rounded-lg bg-amber-700 px-4 py-3 text-center text-lg font-semibold text-white hover:bg-amber-800';

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{customer.name}</h1>
            <div className="num text-stone-500">{customer.phone}</div>
            <div className="text-stone-500">{customer.address}</div>
          </div>
          <div className="text-end">
            <div className="text-stone-600">{t('wallet')}</div>
            <div className="text-3xl font-bold"><Kg value={customer.walletKg} man /></div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => navigate('statement')}>{t('statement')}</Button>
          <Button onClick={() => setEditing(true)}>{t('edit')}</Button>
          <Button onClick={() => manage.mutate(customer.archivedAt ? 'unarchive' : 'archive')}>
            {t(customer.archivedAt ? 'unarchive' : 'archive')}
          </Button>
          {rows.length === 0 && (
            <Button tone="danger" onClick={() => window.confirm(t('confirmRemove')) && manage.mutate('delete')}>
              {t('remove')}
            </Button>
          )}
        </div>
      </Card>
      {editing && <CustomerForm customer={customer} onSaved={() => setEditing(false)} onCancel={() => setEditing(false)} />}
      <ErrorNote error={manage.error ?? voiding.error} />
      {!customer.archivedAt && (
        <div className="grid gap-2 sm:grid-cols-3">
          <Link to="deposit" className={action}>{t('newDeposit')}</Link>
          <Link to="issue" className={action}>{t('issueAtta')}</Link>
          <Link to="return" className={action}>{t('returnWheat')}</Link>
        </div>
      )}
      <Card className="overflow-x-auto">
        <h2 className="mb-2 text-xl font-bold">{t('history')}</h2>
        {rows.length === 0 ? (
          <p className="text-stone-500">{t('noHistory')}</p>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="text-sm text-stone-500">
                {(['date', 'receipt', 'type', 'change', 'balance'] as Word[]).map((w) => (
                  <th key={w} className="p-1 text-start font-medium">{t(w)}</th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((row) => {
                const open = row.type !== 'void' && !cancelled.has(`${row.refTable}:${row.refId}`);
                return (
                  <tr key={row.id} className={`border-t border-stone-100 ${open ? '' : 'text-stone-400'}`}>
                    <td className="p-1"><span className="num">{row.date}</span></td>
                    <td className="p-1"><span className="num">{row.receiptNo}</span></td>
                    <td className="p-1">{t(`t_${row.type}`)}</td>
                    <td className="p-1"><Kg value={row.deltaKg} /></td>
                    <td className="p-1 font-semibold"><Kg value={row.balanceKg} /></td>
                    <td className="p-1 text-end whitespace-nowrap">
                      {row.type !== 'void' && row.type !== 'safai_fee_wallet' && (
                        <button type="button" className="me-3 underline" onClick={() => printReceipt(row.refTable, row.refId)}>
                          {t('printShort')}
                        </button>
                      )}
                      {row.type !== 'void' && row.type !== 'safai_fee_wallet' && (
                        <button type="button" className="me-3 underline" onClick={() => void sendReceipt(row.refTable, row.refId)}>
                          {t('whatsapp')}
                        </button>
                      )}
                      {open && row.type !== 'safai_fee_wallet' && (
                        <>
                          <Link className="me-3 underline" to={`/correct/${row.refTable}/${row.refId}`}>{t('correct')}</Link>
                          <button type="button" className="text-red-700 underline" onClick={() => voiding.ask(row.refTable, row.refId)}>
                            {t('voidEntry')}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
