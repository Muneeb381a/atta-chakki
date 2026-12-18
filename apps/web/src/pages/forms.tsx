import { applyToWallet, D, netKg, pisaiFee, safaiFee, wastagePct, type Grade } from '@chakki/calc';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { api } from '../api';
import { useI18n } from '../i18n';
import { useSettings } from '../settings';
import { Button, Card, ErrorNote, Field, Kg, Line, Rate, Rs } from '../ui';
import {
  Choice, CustomerSelect, entryPath, isWeight, plain, ReasonField, Review, SavedPanel, useCustomer, useRates, WEIGHT,
  type Fix, type Saved,
} from './shared';
import type { EntryKind } from './useVoid';

interface FormProps {
  fix?: Fix;
  onDone: () => void;
  onNew?: () => void;
}

/** Form -> preview -> saved. Nothing is sent before the preview is confirmed. */
function useFlow(kind: EntryKind, fix: Fix | undefined) {
  const path = entryPath(kind, fix);
  const [body, setBody] = useState<Record<string, unknown> | null>(null);
  const [reason, setReason] = useState('');
  const save = useMutation({
    mutationFn: async (): Promise<Saved> => ({
      ...(await api<Saved>(path, { body: fix ? { ...body, reason: reason.trim() } : body })),
      kind,
    }),
  });
  return {
    reviewing: body !== null,
    saved: save.data,
    reason,
    setReason,
    review: (next: Record<string, unknown>) => setBody(next),
    reviewProps: {
      pending: save.isPending,
      error: save.error,
      onConfirm: () => save.mutate(),
      onBack: () => {
        save.reset();
        setBody(null);
      },
    },
  };
}

const weight = z.string().trim().refine(isWeight, 'badWeight');
const optionalWeight = z.string().trim().refine((v) => v === '' || WEIGHT.test(v), 'badWeight');

const weighing = { grossKg: weight, grade: z.enum(['saaf', 'ghair_saaf']), kachraKg: optionalWeight };
const kachraBelowGross = (v: { grossKg: string; grade: Grade; kachraKg: string }) =>
  v.grade === 'saaf' || !isWeight(v.grossKg) || !WEIGHT.test(v.kachraKg || '0') || new D(v.kachraKg || '0').lt(v.grossKg);
const kachraError = { message: 'badKachra', path: ['kachraKg'] };

const cleanKachra = (grade: Grade, kachraKg: string) => (grade === 'saaf' ? '0' : kachraKg || '0');

function HighKachra({ grossKg, kachraKg }: { grossKg: string; kachraKg: string }) {
  const { t } = useI18n();
  const limit = useSettings()?.wastage_warn_pct ?? 8;
  const pct = wastagePct(grossKg, kachraKg);
  if (pct.lte(String(limit))) return null;
  return (
    <p className="rounded-lg bg-yellow-100 p-2 font-semibold">
      {t('wastage')} <span className="num">({pct.toFixed(2)}%)</span>
    </p>
  );
}

export function DepositForm({ customerId: startId, fix, onDone, onNew }: FormProps & { customerId: number }) {
  const { t } = useI18n();
  const [customerId, setCustomerId] = useState(startId);
  const customer = useCustomer(customerId);
  const old = fix?.entry;
  const rates = useRates(fix, old && {
    wheat: old.wheatRate,
    ...(old.grade === 'ghair_saaf' ? { safai_fee: old.safaiRate } : {}),
  });
  const schema = z.object({ ...weighing, safaiFeeMode: z.enum(['cash', 'wallet']) }).refine(kachraBelowGross, kachraError);
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      grossKg: plain(old?.grossKg),
      grade: old?.grade ?? 'saaf',
      kachraKg: old?.grade === 'ghair_saaf' ? plain(old.kachraKg) : '',
      safaiFeeMode: old?.safaiFeeMode ?? 'cash',
    },
  });
  const flow = useFlow('deposits', fix);
  const values = useWatch({ control: form.control });
  const { errors } = form.formState;

  const unclean = values.grade === 'ghair_saaf';
  const kachra = cleanKachra(values.grade ?? 'saaf', values.kachraKg ?? '');
  const valid = schema.safeParse(values).success && rates.wheat !== undefined && (!unclean || rates.safai_fee !== undefined);
  let preview = null;
  if (valid && customer) {
    const net = netKg(values.grossKg!, values.grade!, kachra);
    const safai = safaiFee({
      netKg: net, grade: values.grade!, safaiRate: unclean ? rates.safai_fee! : '0',
      wheatRate: rates.wheat!, mode: values.safaiFeeMode!,
    });
    // A correction first takes the old entry back out of the wallet.
    const undo = old && old.customerId === customerId ? [old.feeKgFromWallet, new D(old.netKg).negated()] : [];
    let after: string | null = null;
    try {
      after = applyToWallet(customer.walletKg, [...undo, net, safai.feeKgFromWallet.negated()].sort(
        (a, b) => new D(b).cmp(a),
      )).toFixed(3);
    } catch {
      after = null; // the server rejects it with the right message
    }
    preview = { net, safai, after };
  }

  if (flow.saved) return <SavedPanel saved={flow.saved} onDone={onDone} onNew={onNew} />;

  const summary = preview && (
    <>
      <Line label={t('netKg')} strong><Kg value={preview.net.toFixed(3)} /></Line>
      {unclean && <Line label={t('kachraKg')}><Kg value={kachra} /></Line>}
      {unclean && (
        <Line label={t('safaiFee')}>
          <Rs value={preview.safai.fee.toFixed(2)} /> (<Rate value={rates.safai_fee!} />/kg)
        </Line>
      )}
      {unclean && values.safaiFeeMode === 'wallet' && (
        <Line label={t('wheatUsed')}><Kg value={preview.safai.feeKgFromWallet.toFixed(3)} /></Line>
      )}
      <Line label={t('cashDue')} strong><Rs value={preview.safai.cashDue.toFixed(2)} /></Line>
      {preview.after && <Line label={t('walletAfter')}><Kg value={preview.after} man /></Line>}
      {unclean && <HighKachra grossKg={values.grossKg!} kachraKg={kachra} />}
    </>
  );

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold">{t('newDeposit')}: {customer?.name}</h1>
      <form
        hidden={flow.reviewing}
        className="space-y-3"
        onSubmit={form.handleSubmit((v) =>
          flow.review({
            customerId,
            grossKg: v.grossKg,
            grade: v.grade,
            kachraKg: cleanKachra(v.grade, v.kachraKg),
            ...(v.grade === 'ghair_saaf' ? { safaiFeeMode: v.safaiFeeMode } : {}),
          }),
        )}
      >
        <Card className="space-y-3">
          {fix && <CustomerSelect value={customerId} onChange={setCustomerId} />}
          <Field label={t('grossKg')} inputMode="decimal" autoFocus error={errors.grossKg?.message} {...form.register('grossKg')} />
          <Choice label={t('grade')} options={[['saaf', t('saaf')], ['ghair_saaf', t('ghair_saaf')]]} {...form.register('grade')} />
          {unclean && (
            <>
              <Field label={t('kachraKg')} inputMode="decimal" error={errors.kachraKg?.message} {...form.register('kachraKg')} />
              <Choice label={t('feeMode')} options={[['cash', t('cash')], ['wallet', t('fromWallet')]]} {...form.register('safaiFeeMode')} />
            </>
          )}
          {fix && <ReasonField value={flow.reason} onChange={flow.setReason} />}
        </Card>
        {summary && <Card>{summary}</Card>}
        <div className="flex gap-2">
          <Button type="submit" tone="primary" disabled={!valid}>{t('review')}</Button>
          <Button onClick={onDone}>{t('cancel')}</Button>
        </div>
      </form>
      {flow.reviewing && <Review {...flow.reviewProps}>{summary}</Review>}
    </div>
  );
}

interface IssuePreview {
  pisaiRate: string;
  wheatUsedKg: string;
  walletKg: string;
  walletAfterKg: string;
  cashDue: string;
}

export function IssueForm({ customerId: startId, fix, onDone, onNew }: FormProps & { customerId: number }) {
  const { t } = useI18n();
  const [customerId, setCustomerId] = useState(startId);
  const customer = useCustomer(customerId);
  const available = customer
    ? new D(customer.walletKg).plus(fix?.entry && fix.entry.customerId === customerId ? fix.entry.wheatUsedKg : '0')
    : null;
  const schema = z.object({
    attaKg: weight.refine((v) => !isWeight(v) || !available || new D(v).lte(available), 'e_INSUFFICIENT_WALLET'),
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    mode: 'onChange',
    defaultValues: { attaKg: plain(fix?.entry.attaKg) },
  });
  const flow = useFlow('issues', fix);
  const attaKg = (useWatch({ control: form.control, name: 'attaKg' }) ?? '').trim();
  const preview = useQuery({
    queryKey: ['issue-preview', customerId, attaKg, fix?.entry.id],
    queryFn: () =>
      api<IssuePreview>('/issues/preview', {
        body: { customerId, attaKg, ...(fix ? { replaces: fix.entry.id } : {}) },
      }),
    enabled: isWeight(attaKg) && !flow.saved && (!available || new D(attaKg).lte(available)),
  });
  const p = preview.data;

  if (flow.saved) return <SavedPanel saved={flow.saved} onDone={onDone} onNew={onNew} />;

  const summary = p && (
    <>
      <Line label={t('wheatTaken')}><Kg value={p.wheatUsedKg} /></Line>
      <Line label={t('pisaiRate')}><Rate value={p.pisaiRate} /></Line>
      <Line label={t('walletAfter')}><Kg value={p.walletAfterKg} man /></Line>
      <div className={new D(p.cashDue).gt(0) ? 'rounded-lg bg-yellow-200 px-2 py-2' : 'px-2'}>
        <Line label={t('cashDue')} strong><Rs value={p.cashDue} /></Line>
      </div>
    </>
  );

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold">{t('issueAtta')}: {customer?.name}</h1>
      <form
        hidden={flow.reviewing}
        className="space-y-3"
        onSubmit={form.handleSubmit((v) => p && flow.review({ customerId, attaKg: v.attaKg }))}
      >
        <Card className="space-y-3">
          {fix && <CustomerSelect value={customerId} onChange={setCustomerId} />}
          {customer && <Line label={t('wallet')}><Kg value={customer.walletKg} man /></Line>}
          <Field label={t('attaKg')} inputMode="decimal" autoFocus error={form.formState.errors.attaKg?.message} {...form.register('attaKg')} />
          {fix && <ReasonField value={flow.reason} onChange={flow.setReason} />}
        </Card>
        <ErrorNote error={preview.error} />
        {summary && <Card>{summary}</Card>}
        <div className="flex gap-2">
          <Button type="submit" tone="primary" disabled={!p}>{t('review')}</Button>
          <Button onClick={onDone}>{t('cancel')}</Button>
        </div>
      </form>
      {flow.reviewing && <Review {...flow.reviewProps}>{summary}</Review>}
    </div>
  );
}

export function ReturnForm({ customerId: startId, fix, onDone, onNew }: FormProps & { customerId: number }) {
  const { t } = useI18n();
  const [customerId, setCustomerId] = useState(startId);
  const customer = useCustomer(customerId);
  const old = fix?.entry;
  const available = customer
    ? new D(customer.walletKg).plus(old && old.customerId === customerId ? old.kg : '0')
    : null;
  const schema = z.object({
    kg: weight.refine((v) => !isWeight(v) || !available || new D(v).lte(available), 'e_INSUFFICIENT_WALLET'),
  });
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { kg: plain(old?.kg) } });
  const flow = useFlow('withdrawals', fix);
  const kg = (useWatch({ control: form.control, name: 'kg' }) ?? '').trim();

  if (flow.saved) return <SavedPanel saved={flow.saved} onDone={onDone} onNew={onNew} />;

  const summary = available && isWeight(kg) && new D(kg).lte(available) && (
    <>
      <Line label={t('returnKg')} strong><Kg value={kg} /></Line>
      <Line label={t('walletAfter')}><Kg value={available.minus(kg).toFixed(3)} man /></Line>
    </>
  );

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold">{t('returnWheat')}: {customer?.name}</h1>
      <form hidden={flow.reviewing} className="space-y-3" onSubmit={form.handleSubmit((v) => flow.review({ customerId, kg: v.kg }))}>
        <Card className="space-y-3">
          {fix && <CustomerSelect value={customerId} onChange={setCustomerId} />}
          {customer && <Line label={t('wallet')}><Kg value={customer.walletKg} man /></Line>}
          <Field label={t('returnKg')} inputMode="decimal" autoFocus error={form.formState.errors.kg?.message} {...form.register('kg')} />
          {fix && <ReasonField value={flow.reason} onChange={flow.setReason} />}
        </Card>
        {summary && <Card>{summary}</Card>}
        <div className="flex gap-2">
          <Button type="submit" tone="primary" disabled={!summary}>{t('review')}</Button>
          <Button onClick={onDone}>{t('cancel')}</Button>
        </div>
      </form>
      {flow.reviewing && <Review {...flow.reviewProps}>{summary}</Review>}
    </div>
  );
}

export function PisaiForm({ fix, onDone, onNew }: FormProps) {
  const { t } = useI18n();
  const basis = useSettings()?.pisai_fee_basis ?? 'net';
  const old = fix?.entry;
  const rates = useRates(fix, old && { [old.grade === 'saaf' ? 'pisai_saaf' : 'pisai_ghair_saaf']: old.rate });
  const schema = z
    .object({ ...weighing, customerLabel: z.string().max(100), attaOutKg: optionalWeight })
    .refine(kachraBelowGross, kachraError);
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      customerLabel: old?.customerLabel ?? '',
      grossKg: plain(old?.grossKg),
      grade: old?.grade ?? 'saaf',
      kachraKg: old?.grade === 'ghair_saaf' ? plain(old.kachraKg) : '',
      attaOutKg: plain(old?.attaOutKg),
    },
  });
  const flow = useFlow('pisai', fix);
  const values = useWatch({ control: form.control });
  const { errors } = form.formState;

  const unclean = values.grade === 'ghair_saaf';
  const kachra = cleanKachra(values.grade ?? 'saaf', values.kachraKg ?? '');
  const rate = unclean ? rates.pisai_ghair_saaf : rates.pisai_saaf;
  const valid = schema.safeParse(values).success && rate !== undefined;
  let preview = null;
  if (valid) {
    const net = netKg(values.grossKg!, values.grade!, kachra);
    preview = {
      net,
      ...pisaiFee({ grossKg: values.grossKg!, netKg: net, grade: values.grade!, rates: { saaf: rate, ghairSaaf: rate }, basis }),
    };
  }

  if (flow.saved) return <SavedPanel saved={flow.saved} onDone={onDone} onNew={onNew} />;

  const summary = preview && (
    <>
      <Line label={t('netKg')}><Kg value={preview.net.toFixed(3)} /></Line>
      <Line label={t('rate')}><Rate value={rate!} />/kg</Line>
      <Line label={t('fee')} strong><Rs value={preview.fee.toFixed(2)} /></Line>
      {unclean && <HighKachra grossKg={values.grossKg!} kachraKg={kachra} />}
    </>
  );

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold">{t('pisai')}</h1>
      <form
        hidden={flow.reviewing}
        className="space-y-3"
        onSubmit={form.handleSubmit((v) =>
          flow.review({
            ...(old?.customerId ? { customerId: old.customerId } : {}),
            customerLabel: v.customerLabel.trim() || undefined,
            grade: v.grade,
            grossKg: v.grossKg,
            kachraKg: cleanKachra(v.grade, v.kachraKg),
            attaOutKg: v.attaOutKg || undefined,
          }),
        )}
      >
        <Card className="space-y-3">
          <Field label={t('grossKg')} inputMode="decimal" autoFocus error={errors.grossKg?.message} {...form.register('grossKg')} />
          <Choice label={t('grade')} options={[['saaf', t('saaf')], ['ghair_saaf', t('ghair_saaf')]]} {...form.register('grade')} />
          {unclean && (
            <Field label={t('kachraKg')} inputMode="decimal" error={errors.kachraKg?.message} {...form.register('kachraKg')} />
          )}
          <Field label={t('attaOut')} inputMode="decimal" error={errors.attaOutKg?.message} {...form.register('attaOutKg')} />
          <Field label={t('customerName')} {...form.register('customerLabel')} />
          {fix && <ReasonField value={flow.reason} onChange={flow.setReason} />}
        </Card>
        {summary && <Card>{summary}</Card>}
        <div className="flex gap-2">
          <Button type="submit" tone="primary" disabled={!valid}>{t('review')}</Button>
          {fix && <Button onClick={onDone}>{t('cancel')}</Button>}
        </div>
      </form>
      {flow.reviewing && <Review {...flow.reviewProps}>{summary}</Review>}
    </div>
  );
}

/** The customer's own wheat comes out of the wallet and is ground for them; they pay the pisai fee in cash. */
export function GrindOwnForm({ customerId: startId, fix, onDone, onNew }: FormProps & { customerId: number }) {
  const { t } = useI18n();
  const [customerId, setCustomerId] = useState(startId);
  const customer = useCustomer(customerId);
  const old = fix?.entry;
  const rate = useRates(fix, old && { pisai_saaf: old.rate }).pisai_saaf;
  // A correction gets back the wheat of the entry it replaces.
  const available = customer
    ? new D(customer.walletKg).plus(old && old.customerId === customerId ? old.netKg : '0')
    : null;
  const schema = z.object({
    kg: weight.refine((v) => !isWeight(v) || !available || new D(v).lte(available), 'e_INSUFFICIENT_WALLET'),
    attaOutKg: optionalWeight,
  });
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { kg: plain(old?.netKg), attaOutKg: plain(old?.attaOutKg) },
  });
  const flow = useFlow('pisai', fix);
  const kg = (useWatch({ control: form.control, name: 'kg' }) ?? '').trim();
  const basis = useSettings()?.pisai_fee_basis ?? 'net';

  if (flow.saved) return <SavedPanel saved={flow.saved} onDone={onDone} onNew={onNew} />;

  const ready = !!available && rate !== undefined && isWeight(kg) && new D(kg).lte(available);
  const fee = ready ? pisaiFee({ grossKg: kg, netKg: kg, grade: 'saaf', rates: { saaf: rate, ghairSaaf: rate }, basis }).fee : null;
  const summary = ready && fee && (
    <>
      <Line label={t('wheatTaken')}><Kg value={new D(kg).toFixed(3)} /></Line>
      <Line label={t('rate')}><Rate value={rate} />/kg</Line>
      <Line label={t('walletAfter')}><Kg value={available.minus(kg).toFixed(3)} man /></Line>
      <div className="rounded-lg bg-yellow-200 px-2 py-2">
        <Line label={t('cashDue')} strong><Rs value={fee.toFixed(2)} /></Line>
      </div>
    </>
  );

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold">{t('grindOwn')}: {customer?.name}</h1>
      <form
        hidden={flow.reviewing}
        className="space-y-3"
        onSubmit={form.handleSubmit((v) =>
          flow.review({ customerId, fromWallet: true, grade: 'saaf', grossKg: v.kg, kachraKg: '0', attaOutKg: v.attaOutKg || undefined }),
        )}
      >
        <Card className="space-y-3">
          {fix && <CustomerSelect value={customerId} onChange={setCustomerId} />}
          {customer && <Line label={t('wallet')}><Kg value={customer.walletKg} man /></Line>}
          <Field label={t('grindKg')} inputMode="decimal" autoFocus error={form.formState.errors.kg?.message} {...form.register('kg')} />
          <Field label={t('attaOut')} inputMode="decimal" error={form.formState.errors.attaOutKg?.message} {...form.register('attaOutKg')} />
          <p className="text-sm text-stone-600">{t('grindNote')}</p>
          {fix && <ReasonField value={flow.reason} onChange={flow.setReason} />}
        </Card>
        {summary && <Card>{summary}</Card>}
        <div className="flex gap-2">
          <Button type="submit" tone="primary" disabled={!summary}>{t('review')}</Button>
          <Button onClick={onDone}>{t('cancel')}</Button>
        </div>
      </form>
      {flow.reviewing && <Review {...flow.reviewProps}>{summary}</Review>}
    </div>
  );
}
