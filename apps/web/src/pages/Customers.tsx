import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import { api, type Customer } from '../api';
import { useI18n } from '../i18n';
import { Button, Card, ErrorNote, Field, Kg } from '../ui';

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
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [archived, setArchived] = useState(false);
  const [adding, setAdding] = useState(false);
  const list = useQuery({
    queryKey: ['customers', q, archived],
    queryFn: () => api<Customer[]>(`/customers?q=${encodeURIComponent(q)}&archived=${archived ? 1 : 0}`),
    placeholderData: (previous) => previous,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-60 flex-1">
          <Field label={t('search')} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        </div>
        <Button tone="primary" onClick={() => setAdding(true)}>{t('newCustomer')}</Button>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} />
        {t('showArchived')}
      </label>
      {adding && <CustomerForm onSaved={(c) => navigate(`/customers/${c.id}`)} onCancel={() => setAdding(false)} />}
      <ErrorNote error={list.error} />
      <Card className="divide-y divide-stone-100 !p-0">
        {list.data?.length === 0 && <p className="p-4 text-stone-500">{t('noCustomers')}</p>}
        {list.data?.map((c) => (
          <Link key={c.id} to={`/customers/${c.id}`} className="flex items-center justify-between gap-3 p-3 hover:bg-amber-50">
            <span>
              <span className="font-semibold">{c.name}</span>
              {c.phone && <span className="num ms-3 text-sm text-stone-500">{c.phone}</span>}
            </span>
            <span className="font-bold"><Kg value={c.walletKg} /></span>
          </Link>
        ))}
      </Card>
    </div>
  );
}
