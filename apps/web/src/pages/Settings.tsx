import { useMutation, useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api } from '../api';
import { Chips, PageHeader } from '../components/kit';
import { useI18n, type Word } from '../i18n';
import { useSettings, type Settings } from '../settings';
import { Button, Card, ErrorNote, Field } from '../ui';

function Select({ label, name, value, options }: { label: string; name: string; value: string; options: [string, string][] }) {
  return (
    <label className="block">
      <span className="mb-1 block font-medium">{label}</span>
      <select name={name} defaultValue={value} className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5">
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );
}

function ShopSettings({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const save = useMutation({ mutationFn: (body: Settings) => api('/settings', { method: 'PUT', body }) });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const v = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    save.mutate({
      shop_name: v.shop_name!,
      shop_phone: v.shop_phone!,
      storage_capacity_kg: v.storage_capacity_kg!.trim(),
      receipt_footer_en: v.receipt_footer_en!,
      receipt_footer_ur: v.receipt_footer_ur!,
      wastage_warn_pct: Number(v.wastage_warn_pct),
      idle_lock_minutes: Number(v.idle_lock_minutes),
      pisai_fee_basis: v.pisai_fee_basis as Settings['pisai_fee_basis'],
      receipt_width_mm: Number(v.receipt_width_mm) as Settings['receipt_width_mm'],
      show_man: v.show_man === 'yes',
    });
  };
  const text = (name: keyof Settings, label: Word, extra: object = {}) => (
    <Field name={name} label={t(label)} defaultValue={String(settings[name])} {...extra} />
  );

  return (
    <Card>
      <h2 className="mb-3 text-xl font-bold">{t('shop')}</h2>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        {text('shop_name', 'shopName')}
        {text('shop_phone', 'phone')}
        {text('storage_capacity_kg', 'capacityLabel', { inputMode: 'decimal', pattern: '\\d{1,8}(\\.\\d{1,3})?' })}
        {text('receipt_footer_en', 'footerEn')}
        {text('receipt_footer_ur', 'footerUr', { dir: 'rtl' })}
        {text('wastage_warn_pct', 'wastagePct', { type: 'number', min: 0, max: 100, step: 'any', required: true })}
        {text('idle_lock_minutes', 'idleMinutes', { type: 'number', min: 1, max: 240, required: true })}
        <Select label={t('paper')} name="receipt_width_mm" value={String(settings.receipt_width_mm)} options={[['58', '58 mm'], ['80', '80 mm']]} />
        <Select label={t('feeBasis')} name="pisai_fee_basis" value={settings.pisai_fee_basis} options={[['net', t('netKg')], ['gross', t('grossWeight')]]} />
        <Select label={t('showMan')} name="show_man" value={settings.show_man ? 'yes' : 'no'} options={[['yes', t('yes')], ['no', t('no')]]} />
        <div className="space-y-2 sm:col-span-2">
          <ErrorNote error={save.error} />
          <Button type="submit" tone="primary" disabled={save.isPending}>{t('save')}</Button>
          {save.isSuccess && <span className="ms-3 text-green-700">{t('saved')}</span>}
        </div>
      </form>
    </Card>
  );
}

function Credentials() {
  const { t } = useI18n();
  const [values, setValues] = useState({ currentPassword: '', newPassword: '', newPin: '' });
  const save = useMutation({
    mutationFn: () =>
      api('/auth/change', { body: Object.fromEntries(Object.entries(values).filter(([, v]) => v !== '')) }),
    onSuccess: () => setValues({ currentPassword: '', newPassword: '', newPin: '' }),
  });
  const field = (name: keyof typeof values, label: Word, extra: object) => (
    <Field
      type="password"
      label={t(label)}
      value={values[name]}
      onChange={(e) => setValues({ ...values, [name]: e.target.value })}
      {...extra}
    />
  );

  return (
    <Card>
      <h2 className="mb-3 text-xl font-bold">{t('changeSecrets')}</h2>
      <form
        className="grid gap-3 sm:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (values.newPassword || values.newPin) save.mutate();
        }}
      >
        {field('currentPassword', 'currentPassword', { required: true })}
        {field('newPassword', 'newPassword', { minLength: 8 })}
        {field('newPin', 'newPin', { pattern: '[0-9]{4,6}', inputMode: 'numeric' })}
        <div className="space-y-2 sm:col-span-3">
          <ErrorNote error={save.error} />
          <Button type="submit" tone="primary" disabled={save.isPending}>{t('save')}</Button>
          {save.isSuccess && <span className="ms-3 text-green-700">{t('saved')}</span>}
        </div>
      </form>
    </Card>
  );
}

export interface SystemStatus {
  backupsEnabled: boolean;
  lastBackupAt: string | null;
  walletMismatches: { id: number; name: string }[];
}
export const useSystemStatus = () =>
  useQuery({ queryKey: ['system'], queryFn: () => api<SystemStatus>('/system/status') }).data;

function Backup() {
  const { t } = useI18n();
  const status = useSystemStatus();
  const run = useMutation({ mutationFn: () => api('/backup/run', { method: 'POST' }) });
  if (status && !status.backupsEnabled) return null;
  return (
    <Card className="space-y-2">
      <h2 className="text-xl font-bold">{t('backup')}</h2>
      <p>
        {t('lastBackup')}:{' '}
        <span className="num">
          {status?.lastBackupAt ? new Date(status.lastBackupAt).toLocaleString('en-GB', { timeZone: 'Asia/Karachi' }) : '—'}
        </span>
      </p>
      <ErrorNote error={run.error} />
      <Button onClick={() => run.mutate()} disabled={run.isPending}>{t('backupNow')}</Button>
    </Card>
  );
}

export function SettingsPage() {
  const { t } = useI18n();
  const settings = useSettings();
  const backups = useSystemStatus()?.backupsEnabled !== false;
  const [tab, setTab] = useState<'shop' | 'security' | 'backup'>('shop');
  return (
    <div className="space-y-4">
      <PageHeader icon="gear" title={t('settings')}>
        <Chips
          label={t('settings')}
          value={tab}
          onChange={setTab}
          options={[['shop', t('shop')], ['security', t('security')], ...(backups ? [['backup', t('backup')] as const] : [])]}
        />
      </PageHeader>
      {tab === 'shop' && settings && <ShopSettings settings={settings} />}
      {tab === 'security' && <Credentials />}
      {tab === 'backup' && <Backup />}
    </div>
  );
}
