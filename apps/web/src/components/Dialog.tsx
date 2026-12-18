import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { Button } from '../ui';

export interface Ask {
  title: string;
  message?: string;
  /** Label of the button that goes ahead. */
  confirm: string;
  danger?: boolean;
  /** Show a box for a reason; the answer is the text typed (maybe empty). */
  reason?: boolean;
}

/** Resolves to the reason text (or '') when confirmed, and to null when the Owner goes back. */
type Confirm = (ask: Ask) => Promise<string | null>;

const Context = createContext<Confirm | null>(null);

export function DialogProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<{ ask: Ask; done: (answer: string | null) => void } | null>(null);
  const [reason, setReason] = useState('');
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);

  const confirm = useCallback<Confirm>(
    (ask) =>
      new Promise((done) => {
        setReason('');
        setOpen({ ask, done });
      }),
    [],
  );
  const close = (answer: string | null) => {
    open?.done(answer);
    setOpen(null);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close(null);
    window.addEventListener('keydown', onKey);
    box.current?.querySelector<HTMLElement>('input, button')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <Context value={confirm}>
      {children}
      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-3 print:hidden" onClick={(e) => e.target === e.currentTarget && close(null)}>
          <div
            ref={box}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="pop w-full max-w-md space-y-3 rounded-2xl border border-[#e7dcc3] bg-[#fffdf7] p-5 shadow-2xl"
          >
            <h2 id={titleId} className={`text-xl font-bold ${open.ask.danger ? 'text-red-800' : ''}`}>{open.ask.title}</h2>
            {open.ask.message && <p className="text-stone-600">{open.ask.message}</p>}
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                close(reason.trim());
              }}
            >
              {open.ask.reason && (
                <input
                  aria-label={open.ask.message ?? open.ask.title}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full rounded-xl border border-[#e0d5ba] bg-white px-3 py-2.5 focus:outline-3 focus:outline-amber-500"
                />
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Button onClick={() => close(null)}>{t('back')}</Button>
                <Button type="submit" tone={open.ask.danger ? 'danger' : 'primary'}>{open.ask.confirm}</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Context>
  );
}

export function useConfirm(): Confirm {
  const confirm = useContext(Context);
  if (!confirm) throw new Error('DialogProvider missing');
  return confirm;
}
