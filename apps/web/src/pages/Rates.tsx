import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api, type CurrentRates, type RateKind } from '../api';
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
  const submit = form.handleSubmit((values) => {
    if (Object.values(values).some((v) => v !== '')) save.mutate(values);
  });

  return (
    <div className="space-y-4">
      <Card>
        <h1 className="mb-3 text-2xl font-bold">{t('todayRates')}</h1>
        <div className="grid gap-3 sm:grid-cols-3">
          {KINDS.map((kind) => (
            <div key={kind}>
              <div className="text-stone-600">{t(kind)}</div>
              <div className="text-3xl font-bold">
                {current.data?.rates[kind] ? <Rate value={current.data.rates[kind]} /> : <span className="text-red-700">{t('notSet')}</span>}
              </div>
            </div>
          ))}
        </div>
      </Card>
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
      <Card>
        <h2 className="mb-2 text-xl font-bold">{t('rateHistory')}</h2>
        <table className="w-full text-start">
          <tbody>
            {history.data?.map((row) => (
              <tr key={row.id} className="border-t border-stone-100">
                <td className="py-1"><span className="num">{row.effectiveFrom}</span></td>
                <td>{t(row.kind)}</td>
                <td className="text-end"><Rate value={row.rate} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
