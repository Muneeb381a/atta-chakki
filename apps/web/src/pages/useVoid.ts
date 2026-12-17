import { useMutation } from '@tanstack/react-query';
import { api } from '../api';
import { useI18n } from '../i18n';

export type EntryKind = 'deposits' | 'issues' | 'withdrawals' | 'pisai';

export function useVoid() {
  const { t } = useI18n();
  const run = useMutation({
    mutationFn: ({ kind, id, reason }: { kind: EntryKind; id: number; reason: string }) =>
      api(`/${kind}/${id}/void`, { body: reason ? { reason } : {} }),
  });
  return {
    error: run.error,
    ask(kind: EntryKind, id: number) {
      // Cancelling the prompt keeps the entry.
      const reason = window.prompt(t('voidAsk'), '');
      if (reason !== null) run.mutate({ kind, id, reason: reason.trim() });
    },
  };
}
