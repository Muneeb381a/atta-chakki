import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import { api, type Customer } from '../api';
import { PageLoader } from '../components/Chakki';
import { Icon } from '../components/Icon';
import { Empty, PageHeader, Pager } from '../components/kit';
import { useI18n } from '../i18n';
import { Button, Card, ErrorNote, Field, Kg } from '../ui';
import { Avatar, CustomerFilters, useCustomerList } from './customerList';

const schema = z.object({
  name: z.string().trim().min(1, 'required').max(100),
  phone: z.string().max(30),
  address: z.string().max(200),
  notes: z.string().max(500),
});
type Values = z.infer<typeof schema>;

export function CustomerForm({ customer, onSaved, onCancel }: {
  customer?: Customer;
  onSaved: (saved: Customer) => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: customer?.name ?? '',
      phone: customer?.phone ?? '',
      address: customer?.address ?? '',
      notes: customer?.notes ?? '',
    },
  });
  const save = useMutation({
    mutationFn: (values: Values) =>
      api<Customer>(customer ? `/customers/${customer.id}` : '/customers', {
        method: customer ? 'PATCH' : 'POST',
        body: values,
      }),
    onSuccess: onSaved,
  });

  return (
    <Card>
      <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="grid gap-3 sm:grid-cols-2">
        <Field label={t('name')} autoFocus error={form.formState.errors.name?.message} {...form.register('name')} />
        <Field label={t('phone')} inputMode="tel" {...form.register('phone')} />
        <Field label={t('address')} {...form.register('address')} />
        <Field label={t('notes')} {...form.register('notes')} />
        <div className="space-y-2 sm:col-span-2">
          <ErrorNote error={save.error} />
          <div className="flex gap-2">
            <Button type="submit" tone="primary" disabled={save.isPending}>{t('save')}</Button>
            <Button onClick={onCancel}>{t('cancel')}</Button>
          </div>
        </div>
      </form>
    </Card>
  );
}

export function Customers() {
  const { t } = useI18n();
  const archive = useMutation({
    mutationFn: ({ id, archived }: { id: number; archived: boolean }) => api(`/customers/${id}/${archived ? 'unarchive' : 'archive'}`, { method: 'POST' }),
  });
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const list = useCustomerList();

  return (
    <div className="space-y-4">
      <PageHeader icon="people" title={t('customers')}>
        <Button tone="primary" onClick={() => setAdding(true)}>{t('newCustomer')}</Button>
      </PageHeader>
      {adding && <CustomerForm onSaved={(saved) => navigate(`/customers/${saved.id}`)} onCancel={() => setAdding(false)} />}
      <CustomerFilters list={list} showArchived />
      <ErrorNote error={list.error} />
      {list.loading && <PageLoader />}
      {!list.loading && list.paged.total === 0 && <Empty text={t('noCustomers')} />}
      <ul className="grid gap-2 sm:grid-cols-2">
        {list.paged.rows.map((row, i) => (
          <li key={row.id} className="rise rounded-2xl border border-[#e7dcc3] bg-[#fffdf7] p-3 shadow-sm transition hover:border-[#e0a526] hover:shadow-md" style={{ animationDelay: `${i * 40}ms` }}>
            <Link to={`/customers/${row.id}`} className="group flex items-center gap-3">
              <Avatar name={row.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{row.name}</span>
                {row.phone && <span className="num text-sm text-stone-500">{row.phone}</span>}
              </span>
              <span className="font-bold whitespace-nowrap"><Kg value={row.walletKg} /></span>
              <Icon name="chevron" className="size-4 rotate-180 text-stone-400 transition group-hover:translate-x-1 rtl:rotate-0" />
            </Link>
            <div className="mt-2 flex justify-end gap-1 border-t border-[#f0e6cc] pt-2">
              <Link to={`/customers/${row.id}?edit=1`} className="rounded-lg border border-[#e0d5ba] bg-white px-3 py-1 text-sm hover:bg-[#fbf1d6]">{t('edit')}</Link>
              <button
                type="button"
                disabled={archive.isPending}
                onClick={() => archive.mutate({ id: row.id, archived: !!row.archivedAt })}
                className="rounded-lg border border-[#e0d5ba] bg-white px-3 py-1 text-sm hover:bg-[#fbf1d6]"
              >
                {t(row.archivedAt ? 'unarchive' : 'archive')}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <ErrorNote error={archive.error} />
      <Pager paged={list.paged} />
    </div>
  );
}
