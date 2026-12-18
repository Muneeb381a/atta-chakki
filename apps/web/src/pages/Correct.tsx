import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import { api } from '../api';
import { useI18n } from '../i18n';
import { ErrorNote } from '../ui';
import { DepositForm, GrindOwnForm, IssueForm, PisaiForm, ReturnForm } from './forms';
import type { EntryKind } from './useVoid';

const FORMS = { deposits: DepositForm, issues: IssueForm, withdrawals: ReturnForm } as const;

export function CorrectEntry() {
  const { t } = useI18n();
  const { kind, id } = useParams() as { kind: EntryKind; id: string };
  const navigate = useNavigate();
  // Loaded once: the form must not change under the owner's hands.
  const entry = useQuery({
    queryKey: ['entry', kind, id],
    queryFn: () => api<Record<string, any>>(`/${kind}/${id}`),
    staleTime: Infinity,
    gcTime: 0,
  });
  if (!entry.data) return entry.error ? <ErrorNote error={entry.error} /> : <p>{t('loading')}</p>;

  const fix = { kind, entry: entry.data };
  const done = () => navigate(-1);
  const Form = kind === 'pisai' ? (entry.data.fromWallet ? GrindOwnForm : null) : FORMS[kind];
  return (
    <div className="space-y-3">
      <p className="rounded-lg bg-yellow-100 p-3 font-semibold">
        {t('correcting')} <span className="num">{entry.data.receiptNo}</span>. {t('oldRates')}
      </p>
      {Form ? <Form customerId={entry.data.customerId} fix={fix} onDone={done} /> : <PisaiForm fix={fix} onDone={done} />}
    </div>
  );
}
