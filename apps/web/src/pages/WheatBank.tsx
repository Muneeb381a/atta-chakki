import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, type Customer } from '../api';
import { useI18n } from '../i18n';
import { Button, Card, ErrorNote, Field, Kg, Line } from '../ui';
import { CustomerForm } from './Customers';

/** One screen for the counter: find the customer, then deposit, give atta or return wheat. */
export function WheatBank() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const list = useQuery({
    queryKey: ['customers', q, false],
    queryFn: () => api<Customer[]>(`/customers?q=${encodeURIComponent(q)}&archived=0`),
    placeholderData: (previous) => previous,
  });
  const held = useQuery({ queryKey: ['balances'], queryFn: () => api<{ totalKg: string }>('/reports/wheat-balances') });
  const action = 'rounded-lg px-3 py-2 text-center font-semibold';

  return (
    <div className="space-y-4">
      <Card>
        <h1 className="text-2xl font-bold">{t('wheatBank')}</h1>
        {held.data && <Line label={t('heldTotal')} strong><Kg value={held.data.totalKg} man /></Line>}
      </Card>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-60 flex-1">
          <Field label={t('search')} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        </div>
        <Button tone="primary" onClick={() => setAdding(true)}>{t('newCustomer')}</Button>
      </div>
      {/* A new customer in the wheat bank has come to deposit, so go straight there. */}
      {adding && <CustomerForm onSaved={(c) => navigate(`/customers/${c.id}/deposit`)} onCancel={() => setAdding(false)} />}
      <ErrorNote error={list.error ?? held.error} />
      <Card className="divide-y divide-stone-100 !p-0">
        {list.data?.length === 0 && <p className="p-4 text-stone-500">{t('noCustomers')}</p>}
        {list.data?.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-3 p-3">
            <Link to={`/customers/${c.id}`} className="min-w-44 flex-1 hover:underline">
              <span className="font-semibold">{c.name}</span>
              {c.phone && <span className="num ms-3 text-sm text-stone-500">{c.phone}</span>}
            </Link>
            <span className="text-lg font-bold"><Kg value={c.walletKg} man /></span>
            <span className="flex gap-2">
              <Link to={`/customers/${c.id}/deposit`} className={`${action} bg-amber-700 text-white hover:bg-amber-800`}>{t('newDeposit')}</Link>
              <Link to={`/customers/${c.id}/issue`} className={`${action} border border-stone-300 hover:bg-stone-50`}>{t('issueAtta')}</Link>
              <Link to={`/customers/${c.id}/return`} className={`${action} border border-stone-300 hover:bg-stone-50`}>{t('returnWheat')}</Link>
            </span>
          </div>
        ))}
      </Card>
    </div>
  );
}
