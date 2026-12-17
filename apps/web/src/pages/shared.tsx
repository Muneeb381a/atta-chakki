import { D } from '@chakki/calc';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { api, type Customer, type CurrentRates, type RateKind } from '../api';
import { useI18n } from '../i18n';
import { printReceipt } from '../print';
import { sendReceipt } from '../whatsapp';
import { Button, Card, ErrorNote, Line, Rs } from '../ui';
import type { EntryKind } from './useVoid';

/** A saved entry that is being corrected. */
export interface Fix {
  kind: EntryKind;
  entry: Record<string, any>;
}

export interface Saved {
  entry: { id: number; receiptNo: string };
  kind: EntryKind;
  cashDue?: string;
  walletKg?: string;
}

export const WEIGHT = /^\d{1,6}(\.\d{1,3})?$/;
export const isWeight = (v: string) => WEIGHT.test(v) && new D(v).gt(0);
export const plain = (v: string | null | undefined) => (v == null ? '' : new D(v).toString());

export const entryPath = (kind: EntryKind, fix?: Fix) => (fix ? `/${kind}/${fix.entry.id}/correct` : `/${kind}`);

const shopDate = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date(iso));

/** Today's rates, or for a correction the rates that applied to the original entry. */
export function useRates(fix?: Fix, snapshot: Partial<Record<RateKind, string>> = {}) {
  const current = useQuery({ queryKey: ['rates'], queryFn: () => api<CurrentRates>('/rates/current') });
  const history = useQuery({
    queryKey: ['rates', 'history'],
    queryFn: () => api<{ kind: RateKind; rate: string; effectiveFrom: string }[]>('/rates/history'),
    enabled: !!fix,
  });
  if (!fix) return current.data?.rates ?? {};
  const date = shopDate(fix.entry.createdAt);
  const rates: Partial<Record<RateKind, string>> = {};
  // History is newest first, so the first match per kind is the one in force that day.
  for (const row of history.data ?? []) if (row.effectiveFrom <= date) rates[row.kind] ??= row.rate;
  return { ...rates, ...snapshot };
}

export const useCustomer = (id: number | null) =>
  useQuery({
    queryKey: ['customer', id],
    queryFn: () => api<Customer>(`/customers/${id}`),
    enabled: id !== null,
  }).data;

/** For corrections: lets the entry move to the right customer. */
export function CustomerSelect({ value, onChange }: { value: number; onChange: (id: number) => void }) {
  const { t } = useI18n();
  const list = useQuery({ queryKey: ['customers', '', false], queryFn: () => api<Customer[]>('/customers') });
  const current = useCustomer(value);
  const options = list.data ?? [];
  return (
    <label className="block">
      <span className="mb-1 block font-medium">{t('name')}</span>
      <select
        className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        {current && !options.some((c) => c.id === current.id) && <option value={current.id}>{current.name}</option>}
        {options.map((c) => (
          <option key={c.id} value={c.id}>{c.name} {c.phone}</option>
        ))}
      </select>
    </label>
  );
}

export function Choice<T extends string>({ label, options, ...register }: {
  label: string;
  options: readonly (readonly [T, string])[];
} & Record<string, any>) {
  return (
    <fieldset>
      <legend className="mb-1 font-medium">{label}</legend>
      <div className="flex gap-2">
        {options.map(([value, text]) => (
          <label key={value} className="flex-1 cursor-pointer rounded-lg border border-stone-300 bg-white p-3 text-center font-semibold has-checked:border-amber-700 has-checked:bg-amber-100 has-focus-visible:outline-3 has-focus-visible:outline-amber-500">
            <input type="radio" className="sr-only" value={value} {...register} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ReasonField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useI18n();
  return (
    <label className="block">
      <span className="mb-1 block font-medium">{t('reason')}</span>
      <input
        className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5"
        value={value}
        required
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function Review({ children, onConfirm, onBack, pending, error }: {
  children: ReactNode;
  onConfirm: () => void;
  onBack: () => void;
  pending: boolean;
  error: unknown;
}) {
  const { t } = useI18n();
  return (
    <Card className="space-y-3">
      <div>{children}</div>
      <ErrorNote error={error} />
      <div className="flex gap-2">
        <Button
          tone="primary"
          className="flex-1 text-lg"
          autoFocus
          disabled={pending}
          onClick={onConfirm}
          // A held-down Enter from the form must not confirm by itself.
          onKeyDown={(e) => e.repeat && e.preventDefault()}
        >
          {t('confirm')}
        </Button>
        <Button onClick={onBack} disabled={pending}>{t('back')}</Button>
      </div>
    </Card>
  );
}

export function SavedPanel({ saved, onNew, onDone }: { saved: Saved; onNew?: () => void; onDone: () => void }) {
  const { t } = useI18n();
  return (
    <Card className="space-y-3 border-green-300 bg-green-50">
      <h2 className="text-2xl font-bold text-green-800">{t('saved')}</h2>
      <Line label={t('receipt')}><span className="num">{saved.entry.receiptNo}</span></Line>
      {saved.cashDue !== undefined && (
        <Line label={t('cashDue')} strong><Rs value={saved.cashDue} /></Line>
      )}
      {saved.walletKg !== undefined && (
        <Line label={t('walletAfter')}><span className="num">{saved.walletKg} kg</span></Line>
      )}
      <div className="flex flex-wrap gap-2">
        <Button tone="primary" autoFocus onClick={() => printReceipt(saved.kind, saved.entry.id)}>{t('print')}</Button>
        <Button onClick={() => void sendReceipt(saved.kind, saved.entry.id)}>{t('whatsapp')}</Button>
        {onNew && <Button onClick={onNew}>{t('newEntry')}</Button>}
        <Button onClick={onDone}>{t('done')}</Button>
      </div>
    </Card>
  );
}
