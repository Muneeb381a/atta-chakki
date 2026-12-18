import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../api';
import { PageLoader } from '../components/Chakki';
import { Icon } from '../components/Icon';
import { Empty, PageHeader, Pager } from '../components/kit';
import { useI18n } from '../i18n';
import { Button, ErrorNote, Kg } from '../ui';
import { CustomerForm } from './Customers';
import { Avatar, CustomerFilters, useCustomerList } from './customerList';

/** One screen for the counter: find the customer, then deposit, give atta or return wheat. */
export function WheatBank() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const list = useCustomerList();
  const held = useQuery({ queryKey: ['balances'], queryFn: () => api<{ totalKg: string }>('/reports/wheat-balances') });
  const action = 'flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-center text-sm font-semibold transition active:scale-95';
  const second = `${action} border border-[#e0d5ba] bg-white hover:bg-[#fbf1d6]`;

  return (
    <div className="space-y-4">
      <PageHeader icon="bank" title={t('wheatBank')}>
        <Button tone="primary" onClick={() => setAdding(true)}>{t('newCustomer')}</Button>
      </PageHeader>
      {held.data && (
        <section className="rise flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-gradient-to-br from-[#163a31] to-[#0d241f] p-5 text-[#f6f1e2] shadow-lg">
          <span className="text-lg text-[#cfe0d6]">{t('heldTotal')}</span>
          <span className="text-3xl font-bold"><Kg value={held.data.totalKg} man /></span>
        </section>
      )}
      {/* A new customer in the wheat bank has come to deposit, so go straight there. */}
      {adding && <CustomerForm onSaved={(c) => navigate(`/customers/${c.id}/deposit`)} onCancel={() => setAdding(false)} />}
      <CustomerFilters list={list} />
      <ErrorNote error={list.error ?? held.error} />
      {list.loading && <PageLoader />}
      {!list.loading && list.paged.total === 0 && <Empty text={t('noCustomers')} />}
      <ul className="grid gap-3 lg:grid-cols-2">
        {list.paged.rows.map((c, i) => (
          <li key={c.id} className="rise rounded-2xl border border-[#e7dcc3] bg-[#fffdf7] p-3 shadow-sm transition hover:shadow-md" style={{ animationDelay: `${i * 40}ms` }}>
            <div className="flex items-center gap-3">
              <Avatar name={c.name} />
              <Link to={`/customers/${c.id}`} className="min-w-0 flex-1 hover:underline">
                <span className="block truncate font-semibold">{c.name}</span>
                {c.phone && <span className="num text-sm text-stone-500">{c.phone}</span>}
              </Link>
              <span className="text-end text-lg font-bold"><Kg value={c.walletKg} /></span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link to={`/customers/${c.id}/deposit`} className={`${action} bg-gradient-to-br from-[#24574a] to-[#153a31] text-white hover:brightness-110`}>
                <Icon name="in" className="size-4" />{t('newDeposit')}
              </Link>
              <Link to={`/customers/${c.id}/issue`} className={second}><Icon name="atta" className="size-4" />{t('issueAtta')}</Link>
              <Link to={`/customers/${c.id}/grind`} className={second}><Icon name="grind" className="size-4" />{t('grindShort')}</Link>
              <Link to={`/customers/${c.id}/return`} className={second}><Icon name="back" className="size-4" />{t('returnWheat')}</Link>
            </div>
          </li>
        ))}
      </ul>
      <Pager paged={list.paged} />
    </div>
  );
}
