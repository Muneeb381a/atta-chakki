import { D, kgToMan } from '@chakki/calc';
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, Ref } from 'react';
import { ApiError } from './api';
import { isWord, useI18n } from './i18n';
import { useSettings } from './settings';

const group = (value: string) => value.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export function Kg({ value, man = false }: { value: string; man?: boolean }) {
  const { t } = useI18n();
  const showMan = useSettings()?.show_man ?? true;
  const [whole, decimals] = new D(value).toFixed(3).split('.');
  return (
    <>
      <span className="num">{`${group(whole!)}.${decimals} kg`}</span>
      {man && showMan && (
        <span className="ms-2 text-sm text-stone-500">
          <span className="num">{kgToMan(new D(value).abs()).toFixed(2)}</span> {t('man')}
        </span>
      )}
    </>
  );
}

/** Whole rupees, as the business rules require on screen. */
export const Rs = ({ value }: { value: string }) => <span className="num">Rs {group(new D(value).toFixed(0))}</span>;
/** Rates keep their paisa. */
export const Rate = ({ value }: { value: string }) => <span className="num">Rs {group(new D(value).toFixed(2))}</span>;

export function Button({
  tone = 'plain',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'plain' | 'danger'; ref?: Ref<HTMLButtonElement> }) {
  const tones = {
    primary: 'bg-amber-700 text-white hover:bg-amber-800',
    plain: 'bg-white border border-stone-300 hover:bg-stone-50',
    danger: 'bg-white border border-red-300 text-red-700 hover:bg-red-50',
  };
  return (
    <button
      type="button"
      {...props}
      className={`rounded-lg px-4 py-2.5 font-semibold focus:outline-3 focus:outline-amber-500 disabled:opacity-50 ${tones[tone]} ${className}`}
    />
  );
}

export function Field({
  label,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; ref?: Ref<HTMLInputElement> }) {
  const { t } = useI18n();
  return (
    <label className="block">
      <span className="mb-1 block font-medium">{label}</span>
      <input
        autoComplete="off"
        {...props}
        aria-invalid={!!error}
        className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-xl focus:outline-3 focus:outline-amber-500 aria-invalid:border-red-500"
      />
      {error && <span className="mt-1 block text-sm text-red-700">{isWord(error) ? t(error) : error}</span>}
    </label>
  );
}

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={`rounded-xl border border-stone-200 bg-white p-4 shadow-sm ${className}`}>{children}</div>
);

export function ErrorNote({ error }: { error: unknown }) {
  const { t } = useI18n();
  if (!error) return null;
  const key = error instanceof ApiError ? `e_${error.code}` : '';
  const message = isWord(key) ? t(key) : error instanceof Error ? error.message : String(error);
  return (
    <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">
      {message}
    </p>
  );
}

export function Line({ label, children, strong = false }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 py-1 ${strong ? 'text-2xl font-bold' : ''}`}>
      <span className={strong ? '' : 'text-stone-600'}>{label}</span>
      <span>{children}</span>
    </div>
  );
}
