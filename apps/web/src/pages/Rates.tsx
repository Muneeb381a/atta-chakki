import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useState } from 'react';
import { z } from 'zod';
import { api, type CurrentRates, type RateKind } from '../api';
import { Chips, DataTable, PageHeader, Pager, usePaged } from '../components/kit';
import { useI18n } from '../i18n';
import { Button, Card, ErrorNote, Field, Rate } from '../ui';

const KINDS: RateKind[] = ['wheat', 'atta', 'safai_fee', 'pisai_saaf', 'pisai_ghair_saaf'];
const rate = z.string().trim().regex(/^(\d{1,6}(\.\d{1,2})?)?$/, 'badRate');
const schema = z.object({ wheat: rate, atta: rate, safai_fee: rate, pisai_saaf: rate, pisai_ghair_saaf: rate });
type Values = z.infer<typeof schema>;

export function Rates() {
  const { t } = useI18n();
  const current = useQuery({ queryKey: ['rates'], queryFn: () => api<CurrentRates>('/rates/current') });
  const history = useQuery({
    queryKey: ['rates', 'history'],
    queryFn: () => api<{ id: number; kind: RateKind; rate: string; effectiveFrom: string }[]>('/rates/history'),
  });
  const form = useForm<Values>({ resolver: zodResolver(schema) });
  const save = useMutation({
    mutationFn: (values: Values) =>
      api('/rates', { body: { rates: Object.fromEntries(Object.entries(values).filter(([, v]) => v !== '')) } }),
    onSuccess: () => form.reset(),
  });
  const [kindFilter, setKindFilter] = useState<'all' | RateKind>('all');
  const paged = usePaged((history.data ?? []).filter((r) => kindFilter === 'all' || r.kind === kindFilter), 10, kindFilter);
  const submit = form.handleSubmit((values) => {
    if (Object.values(values).some((v) => v !== '')) save.mutate(values);
  });

  return (
    <div className="space-y-4">
      <PageHeader icon="tag" title={t('todayRates')} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {KINDS.map((kind, i) => (
          <div key={kind} className="rise rounded-2xl border border-[#e7dcc3] bg-[#fffdf7] p-3 shadow-sm" style={{ animationDelay: `${i * 60}ms` }}>
            <div className="text-sm text-stone-600">{t(kind)}</div>
            <div className="text-2xl font-bold">
              {current.data?.rates[kind] ? <Rate value={current.data.rates[kind]} /> : <span className="text-red-700">{t('notSet')}</span>}
            </div>
            <button
              type="button"
              className="mt-1 text-sm underline"
              onClick={() => {
                form.setValue(kind, current.data?.rates[kind] ?? '');
                form.setFocus(kind);
              }}
            >
              {t('edit')}
            </button>
          </div>
        ))}
      </div>
      <Card>
        <h2 className="mb-3 text-xl font-bold">{t('setRates')}</h2>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          {KINDS.map((kind) => (
            <Field
              key={kind}
              label={`${t(kind)} (${t('perKg')})`}
              inputMode="decimal"
              error={form.formState.errors[kind]?.message}
              {...form.register(kind)}
            />
          ))}
          <div className="space-y-2 sm:col-span-2">
            <ErrorNote error={save.error} />
            <Button type="submit" tone="primary" disabled={save.isPending}>{t('save')}</Button>
          </div>
        </form>
      </Card>
      <Card className="space-y-3">
        <h2 className="text-xl font-bold">{t('rateHistory')}</h2>
        <Chips label={t('filter')} value={kindFilter} onChange={setKindFilter} options={[['all', t('allOnes')], ...KINDS.map((k) => [k, t(k)] as const)]} />
        <DataTable
          columns={[
            { head: t('date'), cell: (row) => <span className="num">{row.effectiveFrom}</span> },
            { head: t('type'), cell: (row) => t(row.kind) },
            { head: t('rate'), className: 'text-end', cell: (row) => <strong><Rate value={row.rate} /></strong> },
          ]}
          rows={paged.rows}
          rowKey={(row) => row.id}
          empty={t('noHistory')}
        />
        <Pager paged={paged} />
      </Card>
    </div>
  );
}
