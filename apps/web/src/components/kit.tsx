import { useEffect, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useI18n } from '../i18n';
import { Icon, type IconName } from './Icon';

export function PageHeader({ icon, title, hint, children }: { icon: IconName; title: ReactNode; hint?: ReactNode; children?: ReactNode }) {
  return (
    <header className="rise flex flex-wrap items-center gap-3 print:hidden">
      <span className="rounded-2xl bg-gradient-to-br from-[#1f4a3e] to-[#0d241f] p-3 text-[#f6d77e] shadow-md">
        <Icon name={icon} className="size-6" />
      </span>
      <div className="min-w-[12rem] flex-1">
        <h1 className="text-2xl font-bold">{title}</h1>
        {hint && <p className="text-sm text-stone-500">{hint}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

/** A row of choices where exactly one is active: filters and tabs. */
export function Chips<T extends string>({ label, value, onChange, options }: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly (readonly [T, ReactNode])[];
}) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-[#ece4d0] p-1 print:hidden">
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === value}
          onClick={() => onChange(v)}
          className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-sm font-semibold transition-all duration-200 ${
            v === value ? 'bg-[#1f4a3e] text-white shadow' : 'text-stone-600 hover:bg-white/70'
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder, autoFocus = false }: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoFocus?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="relative min-w-56 flex-1 print:hidden">
      <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-stone-400"><Icon name="search" /></span>
      <input
        type="text"
        aria-label={placeholder}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-2xl border border-[#e0d5ba] bg-white py-2.5 ps-10 pe-10 shadow-sm focus:outline-3 focus:outline-amber-500"
      />
      {value && (
        <button type="button" aria-label={t('clear')} onClick={() => onChange('')} className="absolute inset-y-0 end-2 px-1 text-stone-400 hover:text-stone-700">
          <Icon name="close" className="size-4" />
        </button>
      )}
    </div>
  );
}

/** True while the browser is printing, so a paged list can print in full. */
function usePrinting() {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);
  return printing;
}

/** Pages of a list. Changing `filterKey` goes back to the first page. */
export function usePaged<T>(items: T[], size: number, filterKey = '') {
  const [state, setState] = useState({ page: 1, key: filterKey });
  const printing = usePrinting();
  const pages = Math.max(1, Math.ceil(items.length / size));
  const page = Math.min(state.key === filterKey ? state.page : 1, pages);
  const first = (page - 1) * size;
  return {
    rows: printing ? items : items.slice(first, first + size),
    page,
    pages,
    total: items.length,
    from: items.length ? first + 1 : 0,
    to: Math.min(first + size, items.length),
    go: (next: number) => setState({ page: next, key: filterKey }),
  };
}

export function Pager({ paged }: { paged: ReturnType<typeof usePaged<any>> }) {
  const { t } = useI18n();
  if (paged.pages <= 1) return null;
  const button = 'flex items-center gap-1 rounded-xl border border-[#e0d5ba] bg-white px-3 py-2 text-sm font-semibold transition hover:bg-[#fbf1d6] disabled:opacity-40';
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 print:hidden">
      <span className="num text-sm text-stone-500">{paged.from}–{paged.to} / {paged.total}</span>
      <span className="flex items-center gap-2">
        <button type="button" className={button} disabled={paged.page === 1} onClick={() => paged.go(paged.page - 1)}>
          <Icon name="chevron" className="size-4 rtl:rotate-180" /> {t('prev')}
        </button>
        <span className="num text-sm font-semibold">{paged.page} / {paged.pages}</span>
        <button type="button" className={button} disabled={paged.page === paged.pages} onClick={() => paged.go(paged.page + 1)}>
          {t('next')} <Icon name="chevron" className="size-4 rotate-180 rtl:rotate-0" />
        </button>
      </span>
    </div>
  );
}

export interface Column<T> {
  head: string;
  cell: (row: T) => ReactNode;
  className?: string;
}

/** A table that turns into cards on a phone. */
export function DataTable<T>({ columns, rows, rowKey, rowClass, empty }: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  rowClass?: (row: T) => string;
  empty?: string;
}) {
  if (rows.length === 0) return empty ? <Empty text={empty} /> : null;
  return (
    <div className="overflow-x-auto">
      <table className="stack w-full">
        <thead>
          <tr className="text-sm text-stone-500">
            {columns.map((c, i) => <th key={i} className={`p-2 text-start font-medium ${c.className ?? ''}`}>{c.head}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className={`border-t border-[#eee3c8] transition-colors hover:bg-[#fbf5e2] ${rowClass?.(row) ?? ''}`}>
              {columns.map((c, i) => <td key={i} data-label={c.head} className={`p-2 ${c.className ?? ''}`}>{c.cell(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const Empty = ({ text }: { text: string }) => (
  <div className="flex flex-col items-center gap-2 py-10 text-center text-stone-500">
    <Icon name="bank" className="size-10 text-[#c9a54e]" />
    {text}
  </div>
);
