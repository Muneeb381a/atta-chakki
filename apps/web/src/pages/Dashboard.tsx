import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api, type CurrentRates } from '../api';
import { useI18n } from '../i18n';
import { Card, ErrorNote, Kg, Rs } from '../ui';
import { useSystemStatus } from './Settings';

interface Summary {
  depositsKg: string;
  attaKg: string;
  pisaiKg: string;
  kachraKg: string;
  cash: string;
  heldKg: string;
}

export function Dashboard() {
  const { t } = useI18n();
  const summary = useQuery({ queryKey: ['dashboard'], queryFn: () => api<Summary>('/dashboard') });
  const rates = useQuery({ queryKey: ['rates'], queryFn: () => api<CurrentRates>('/rates/current') });
  const s = summary.data;
  const system = useSystemStatus();
  // The hourly backup should never be a full day old.
  const backupOld = system?.backupsEnabled && (!system.lastBackupAt || Date.now() - Date.parse(system.lastBackupAt) > 26 * 60 * 60 * 1000);

  return (
    <div className="space-y-4">
      {!!rates.data?.missing.length && (
        <Link to="/rates" className="block rounded-lg bg-yellow-100 p-3 font-semibold underline">
          {t('ratesMissing')}
        </Link>
      )}
      {backupOld && (
        <Link to="/settings" className="block rounded-lg bg-yellow-100 p-3 font-semibold underline">
          {t('backupOld')}
        </Link>
      )}
      {!!system?.walletMismatches.length && (
        <p role="alert" className="rounded-lg bg-red-100 p-3 font-semibold text-red-800">
          {t('walletBad')} {system.walletMismatches.map((w) => w.name).join(', ')}
        </p>
      )}
      <ErrorNote error={summary.error} />
      {s && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { label: t('cashToday'), value: <Rs value={s.cash} /> },
            { label: t('depositsToday'), value: <Kg value={s.depositsKg} /> },
            { label: t('attaToday'), value: <Kg value={s.attaKg} /> },
            { label: t('pisaiToday'), value: <Kg value={s.pisaiKg} /> },
            { label: t('kachraToday'), value: <Kg value={s.kachraKg} /> },
            { label: t('heldTotal'), value: <Kg value={s.heldKg} man /> },
          ].map((tile) => (
            <Card key={tile.label}>
              <div className="text-stone-600">{tile.label}</div>
              <div className="mt-1 text-2xl font-bold">{tile.value}</div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
