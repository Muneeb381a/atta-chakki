import { useMutation } from '@tanstack/react-query';
import { api } from '../api';
import { useConfirm } from '../components/Dialog';
import { useI18n } from '../i18n';

export type EntryKind = 'deposits' | 'issues' | 'withdrawals' | 'pisai';

export function useVoid() {
  const { t } = useI18n();
  const confirm = useConfirm();
  const run = useMutation({
    mutationFn: ({ kind, id, reason }: { kind: EntryKind; id: number; reason: string }) =>
      api(`/${kind}/${id}/void`, { body: reason ? { reason } : {} }),
  });
  return {
    error: run.error,
    async ask(kind: EntryKind, id: number) {
      // Going back keeps the entry.
      const reason = await confirm({ title: t('voidEntry'), message: t('voidAsk'), confirm: t('voidEntry'), danger: true, reason: true });
      if (reason !== null) run.mutate({ kind, id, reason });
    },
  };
}
