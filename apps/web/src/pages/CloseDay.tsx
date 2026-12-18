import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { useConfirm } from '../components/Dialog';
import { useI18n } from '../i18n';
import { Button, ErrorNote, Kg, Rs } from '../ui';

export interface DayTotals {
  date: string;
  depositsKg: string;
  attaKg: string;
  returnedKg: string;
  pisaiKg: string;
  kachraKg: string;
  cash: string;
  cashBySource: Record<'safai_fee' | 'issue_cash' | 'pisai' | 'void', string>;
  entries: number;
}
export interface DayReport {
  totals: DayTotals;
  closed: { closedAt: string; totals: DayTotals } | null;
}

export const useDayReport = (date: string) =>
  useQuery({
    queryKey: ['day', date],
    queryFn: () => api<DayReport>(date ? `/reports/daily?date=${date}` : '/reports/daily'),
  });

/** Close button, or for a closed day what changed since. */
export function CloseDay({ report }: { report: DayReport }) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const { totals, closed } = report;
  const close = useMutation({ mutationFn: () => api(`/days/${totals.date}/close`, { method: 'POST' }) });

  if (!closed) {
    return (
      <div className="space-y-2 print:hidden">
        <ErrorNote error={close.error} />
        <Button
          onClick={async () => (await confirm({ title: t('closeDay'), message: t('confirmClose'), confirm: t('closeDay') })) !== null && close.mutate()}
          disabled={close.isPending}
        >
          {t('closeDay')}
        </Button>
      </div>
    );
  }
  const changed = closed.totals.cash !== totals.cash || closed.totals.entries !== totals.entries
    || closed.totals.depositsKg !== totals.depositsKg || closed.totals.attaKg !== totals.attaKg;
  return (
    <div className="space-y-1">
      <p className="font-semibold text-green-800">{t('dayClosed')}</p>
      {changed && (
        <div className="rounded-lg bg-yellow-100 p-3">
          <p className="font-semibold">{t('changedAfterClose')}</p>
          <p>{t('cashTotal')}: <Rs value={closed.totals.cash} /></p>
          <p>{t('depositsToday')}: <Kg value={closed.totals.depositsKg} /></p>
          <p>{t('attaToday')}: <Kg value={closed.totals.attaKg} /></p>
        </div>
      )}
    </div>
  );
}
