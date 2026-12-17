import { D } from '@chakki/calc';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, type Customer } from '../api';
import { Chips, SearchBox, usePaged } from '../components/kit';
import { useI18n } from '../i18n';

/** Search, filters, order and pages for the customer lists. */
export function useCustomerList() {
  const [q, setQ] = useState('');
  const [archived, setArchived] = useState<'0' | '1'>('0');
  const [wheat, setWheat] = useState<'all' | 'with' | 'without'>('all');
  const [sort, setSort] = useState<'name' | 'wheat'>('name');
  const list = useQuery({
    queryKey: ['customers', q, archived === '1'],
    queryFn: () => api<Customer[]>(`/customers?q=${encodeURIComponent(q)}&archived=${archived}`),
    placeholderData: (previous) => previous,
  });
  const shown = (list.data ?? []).filter((c) => wheat === 'all' || new D(c.walletKg).gt(0) === (wheat === 'with'));
  // The server sends them by name; only the other order needs sorting here.
  if (sort === 'wheat') shown.sort((a, b) => new D(b.walletKg).cmp(a.walletKg));
  const paged = usePaged(shown, 10, `${q}|${archived}|${wheat}|${sort}`);
  return { q, setQ, archived, setArchived, wheat, setWheat, sort, setSort, paged, loading: list.isPending, error: list.error };
}

export function CustomerFilters({ list, showArchived = false }: { list: ReturnType<typeof useCustomerList>; showArchived?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchBox value={list.q} onChange={list.setQ} placeholder={t('search')} autoFocus={window.matchMedia('(min-width: 768px)').matches} />
      <Chips label={t('filter')} value={list.wheat} onChange={list.setWheat} options={[['all', t('allOnes')], ['with', t('withWheat')], ['without', t('noWheat')]]} />
      <Chips label={t('sort')} value={list.sort} onChange={list.setSort} options={[['name', t('byName')], ['wheat', t('mostWheat')]]} />
      {showArchived && (
        <Chips label={t('showArchived')} value={list.archived} onChange={list.setArchived} options={[['0', t('activeOnes')], ['1', t('archivedOnes')]]} />
      )}
    </div>
  );
}

export const Avatar = ({ name }: { name: string }) => (
  <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#f6d77e] to-[#d99a1c] text-lg leading-none font-bold text-[#3b2800]">
    {name.trim().charAt(0).toUpperCase()}
  </span>
);
