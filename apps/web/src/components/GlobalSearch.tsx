import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api';
import { useI18n, type Word } from '../i18n';
import { Kg } from '../ui';
import { Icon, type IconName } from './Icon';
import { PAGES } from './pages';

interface Found {
  customers: { id: number; name: string; phone: string | null; walletKg: string }[];
  receipts: { kind: 'deposits' | 'issues' | 'withdrawals' | 'pisai'; id: number; receiptNo: string; date: string; customerId: number | null; name: string | null }[];
}

const KIND_WORD: Record<Found['receipts'][number]['kind'], Word> = {
  deposits: 't_deposit',
  issues: 't_issue',
  withdrawals: 't_withdrawal',
  pisai: 'pisai',
};

interface Item {
  key: string;
  group: Word;
  icon: IconName;
  to: string;
  label: ReactNode;
  aside?: ReactNode;
}

function useDebounced(value: string, ms: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/** One box for customers, receipt numbers and screens. Arrow keys choose, Enter opens. */
export function GlobalSearch({ autoFocus = false, onDone }: { autoFocus?: boolean; onDone?: () => void }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const q = useDebounced(text.trim(), 200);
  const result = useQuery({
    queryKey: ['search', q],
    queryFn: () => api<Found>(`/search?q=${encodeURIComponent(q)}`),
    enabled: q !== '',
    placeholderData: (previous) => previous,
  });

  const needle = text.trim().toLowerCase();
  // While typing, don't offer answers that belong to what was typed before.
  const found = q === text.trim() ? result.data : undefined;
  const items: Item[] = needle === '' || !found ? [] : [
    ...(found?.customers ?? []).map((c): Item => ({
      key: `c${c.id}`, group: 'customers', icon: 'people', to: `/customers/${c.id}`,
      label: <><strong>{c.name}</strong> <span className="num text-sm text-stone-500">{c.phone}</span></>,
      aside: <Kg value={c.walletKg} />,
    })),
    ...(found?.receipts ?? []).map((r): Item => ({
      key: `${r.kind}${r.id}`, group: 'receipts', icon: 'receipt', to: r.customerId ? `/customers/${r.customerId}` : '/pisai',
      label: <><strong className="num">{r.receiptNo}</strong> {t(KIND_WORD[r.kind])}{r.name ? ` · ${r.name}` : ''}</>,
      aside: <span className="num text-sm">{r.date}</span>,
    })),
    ...PAGES.filter((p) => t(p.word).toLowerCase().includes(needle)).map((p): Item => ({
      key: p.to, group: 'screens', icon: p.icon, to: p.to, label: t(p.word),
    })),
  ];
  const chosen = Math.min(at, Math.max(0, items.length - 1));
  // Enter pressed before the answer arrived: open the first result when it does.
  const [enterWaiting, setEnterWaiting] = useState(false);

  const go = (item: Item) => {
    setText('');
    setOpen(false);
    onDone?.();
    navigate(item.to);
  };
  useEffect(() => {
    if (!enterWaiting || !found) return;
    setEnterWaiting(false);
    if (items[0]) go(items[0]);
  });

  return (
    <div className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <span className="pointer-events-none absolute inset-y-0 start-4 flex items-center text-stone-400"><Icon name="search" /></span>
      <input
        type="text"
        role="combobox"
        aria-expanded={open && needle !== ''}
        aria-controls="search-results"
        aria-label={t('globalSearch')}
        placeholder={t('globalSearch')}
        autoFocus={autoFocus}
        autoComplete="off"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setAt(0);
          setEnterWaiting(false);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setAt(Math.min(chosen + 1, items.length - 1));
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            setAt(Math.max(chosen - 1, 0));
          }
          if (e.key === 'Enter') {
            if (items[chosen]) go(items[chosen]);
            else if (needle !== '' && !found) setEnterWaiting(true);
          }
          if (e.key === 'Escape') {
            setText('');
            onDone?.();
          }
        }}
        className="w-full rounded-2xl border border-[#e0d5ba] bg-white py-3 ps-12 pe-4 shadow-sm focus:outline-3 focus:outline-amber-500"
      />
      {open && needle !== '' && (
        <div id="search-results" role="listbox" className="pop absolute inset-x-0 top-full z-30 mt-2 max-h-[60vh] overflow-y-auto rounded-2xl border border-[#e7dcc3] bg-[#fffdf7] p-2 text-stone-900 shadow-2xl">
          {items.length === 0 && <p className="p-3 text-stone-500">{found ? t('noResults') : t('loading')}</p>}
          {items.map((item, i) => (
            <div key={item.key} role="presentation">
              {items[i - 1]?.group !== item.group && <div className="px-2 pt-2 text-xs font-bold text-stone-400">{t(item.group)}</div>}
              <button
                type="button"
                role="option"
                aria-selected={i === chosen}
                onMouseEnter={() => setAt(i)}
                onClick={() => go(item)}
                className={`flex w-full items-center gap-3 rounded-xl p-2 text-start ${i === chosen ? 'bg-[#fbf1d6]' : ''}`}
              >
                <span className="rounded-lg bg-[#1f4a3e] p-1.5 text-[#f6d77e]"><Icon name={item.icon} className="size-4" /></span>
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.aside}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
