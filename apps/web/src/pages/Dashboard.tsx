import { D, kgToMan } from '@chakki/calc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { api, type CurrentRates, type RateKind } from '../api';
import { useI18n } from '../i18n';
import { useSettings } from '../settings';
import { Button, ErrorNote, Kg, Rate, Rs } from '../ui';
import { useSystemStatus } from './Settings';
import { Silo } from './Silo';
import { useCountUp } from './useCountUp';

interface Summary {
  date: string;
  depositsKg: string;
  attaKg: string;
  returnedKg: string;
  pisaiKg: string;
  kachraKg: string;
  cash: string;
  heldKg: string;
}

const RATE_KINDS: RateKind[] = ['wheat', 'atta', 'safai_fee', 'pisai_saaf', 'pisai_ghair_saaf'];
/** From this share of capacity the godown is flagged as filling up. */
const NEARLY_FULL = 80;

const whole = (v: string) => new D(v).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

const ICONS = {
  in: 'M12 3v12m0 0-5-5m5 5 5-5M4 21h16',
  atta: 'M8 7h8l2 12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L8 7Zm1 0-1-4h8l-1 4M10 13h4',
  back: 'M9 7 4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2',
  grind: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-5v3m0 12v3M3 12h3m12 0h3M6 6l2 2m8 8 2 2M18 6l-2 2M8 16l-2 2',
  dust: 'M5 8h9a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M4 16h6a2.5 2.5 0 1 1-2.5 2.5',
} as const;

const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={ICONS[name]} />
  </svg>
);

const Panel = ({ children, className = '', order = 0 }: { children: ReactNode; className?: string; order?: number }) => (
  <section className={`rise rounded-2xl border border-[#e7dcc3] bg-[#fffdf7] p-4 shadow-sm ${className}`} style={{ animationDelay: `${order * 70}ms` }}>
    {children}
  </section>
);

/** Lets the Owner tell the app how much the godown holds, right where it is needed. */
function CapacityForm({ current, onDone }: { current: string; onDone: () => void }) {
  const { t } = useI18n();
  const [value, setValue] = useState(current);
  const save = useMutation({
    mutationFn: () => api('/settings', { method: 'PUT', body: { storage_capacity_kg: value.trim() } }),
    onSuccess: onDone,
  });
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <label className="block">
        <span className="mb-1 block text-sm text-[#cfe0d6]">{t('capacityLabel')}</span>
        <input
          autoFocus
          required
          inputMode="decimal"
          pattern="\d{1,8}(\.\d{1,3})?"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="w-44 rounded-lg border-0 bg-white px-3 py-2 text-xl text-stone-900 focus:outline-3 focus:outline-amber-400"
        />
      </label>
      <ErrorNote error={save.error} />
      <Button type="submit" tone="primary" disabled={save.isPending}>{t('save')}</Button>
    </form>
  );
}

function Godown({ heldKg, customers }: { heldKg: string; customers: number }) {
  const { t } = useI18n();
  const settings = useSettings();
  const [editing, setEditing] = useState(false);
  const capacity = settings?.storage_capacity_kg ?? '';
  const known = capacity !== '' && new D(capacity).gt(0);
  const pct = known ? new D(heldKg).div(capacity).times(100) : new D(0);
  const shown = useCountUp(heldKg);
  const space = known ? D.max(0, new D(capacity).minus(heldKg)).toFixed(3) : null;
  const state = pct.gte(100)
    ? { icon: '■', text: t('godownFull'), tone: 'bg-[#fbdcd5] text-[#8c1f0f]' }
    : pct.gte(NEARLY_FULL)
      ? { icon: '▲', text: t('godownNearly'), tone: 'bg-[#fde8b0] text-[#6e4600]' }
      : { icon: '●', text: t('godownOk'), tone: 'bg-[#d5efd9] text-[#14532d]' };

  return (
    <section className="rise relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#163a31] to-[#0d241f] p-5 text-[#f6f1e2] shadow-lg">
      <div className="flex flex-wrap items-center justify-center gap-6 md:flex-nowrap">
        <Silo ratio={known ? Number(pct.div(100).toFixed(4)) : null} label={t('godown')} />
        <div className="min-w-64 flex-1 space-y-4">
          <div>
            <h1 className="text-lg font-semibold text-[#cfe0d6]">{t('godown')}</h1>
            <div className="num text-5xl font-bold sm:text-6xl">{whole(shown)}</div>
            <span className="ms-2 text-xl text-[#cfe0d6]">kg</span>
            <div className="text-[#cfe0d6]">
              <span className="num">{kgToMan(heldKg).toFixed(2)}</span> {t('man')} · {t('wheatOwners')}: <span className="num">{customers}</span>
            </div>
          </div>

          {known && !editing ? (
            <>
              <div className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold ${state.tone}`}>
                <span aria-hidden>{state.icon}</span> {state.text} · <span className="num">{pct.toFixed(1)}%</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-white/8 p-3">
                  <div className="text-sm text-[#cfe0d6]">{t('spaceLeft')}</div>
                  <div className="whitespace-nowrap text-lg font-bold sm:text-xl"><Kg value={space!} /></div>
                </div>
                <div className="rounded-xl bg-white/8 p-3">
                  <div className="text-sm text-[#cfe0d6]">{t('capacity')}</div>
                  <div className="whitespace-nowrap text-lg font-bold sm:text-xl"><Kg value={capacity} /></div>
                </div>
              </div>
            </>
          ) : settings ? (
            <CapacityForm current={capacity} onDone={() => setEditing(false)} />
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Link to="/bank" className="rounded-xl bg-[#e9a91f] px-5 py-3 text-lg font-bold text-[#2b1d00] transition hover:-translate-y-0.5 hover:bg-[#f6bb35]">
              {t('newDeposit')}
            </Link>
            {known && !editing && (
              <button type="button" className="text-sm text-[#cfe0d6] underline" onClick={() => setEditing(true)}>{t('changeCapacity')}</button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export function Dashboard() {
  const { t } = useI18n();
  const summary = useQuery({ queryKey: ['dashboard'], queryFn: () => api<Summary>('/dashboard') });
  const rates = useQuery({ queryKey: ['rates'], queryFn: () => api<CurrentRates>('/rates/current') });
  const balances = useQuery({
    queryKey: ['balances'],
    queryFn: () => api<{ customers: { id: number; name: string; walletKg: string }[] }>('/reports/wheat-balances'),
  });
  const system = useSystemStatus();
  // The hourly backup should never be a full day old.
  const backupOld = system?.backupsEnabled && (!system.lastBackupAt || Date.now() - Date.parse(system.lastBackupAt) > 26 * 60 * 60 * 1000);
  const s = summary.data;
  const owners = balances.data?.customers ?? [];
  const top = owners.slice(0, 5);
  const cash = useCountUp(s?.cash ?? '0');

  return (
    <div className="space-y-4">
      {!!rates.data?.missing.length && (
        <Link to="/rates" className="block rounded-xl bg-yellow-100 p-3 font-semibold underline">{t('ratesMissing')}</Link>
      )}
      {backupOld && (
        <Link to="/settings" className="block rounded-xl bg-yellow-100 p-3 font-semibold underline">{t('backupOld')}</Link>
      )}
      {!!system?.walletMismatches.length && (
        <p role="alert" className="rounded-xl bg-red-100 p-3 font-semibold text-red-800">
          {t('walletBad')} {system.walletMismatches.map((w) => w.name).join(', ')}
        </p>
      )}
      <ErrorNote error={summary.error ?? balances.error} />

      {s && (
        <>
          <Godown heldKg={s.heldKg} customers={owners.length} />

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Panel order={1} className="!border-[#e0a526] !bg-gradient-to-br !from-[#ffe9ad] !to-[#f8cf63]">
              <div className="font-semibold text-[#5c3d00]">{t('cashToday')}</div>
              <div className="num text-4xl font-bold text-[#2b1d00]">Rs {whole(cash)}</div>
              <Link to="/cash" className="block w-fit text-sm text-[#5c3d00] underline">{t('cashRegister')}</Link>
            </Panel>
            {([
              ['in', t('depositsToday'), s.depositsKg],
              ['atta', t('attaToday'), s.attaKg],
              ['back', t('returnedToday'), s.returnedKg],
              ['grind', t('pisaiToday'), s.pisaiKg],
              ['dust', t('kachraToday'), s.kachraKg],
            ] as const).map(([icon, label, value], i) => (
              <Panel key={icon} order={i + 2} className="transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center gap-2 text-stone-600">
                  <span className="rounded-lg bg-[#1f4a3e] p-1.5 text-[#f6e7b8]"><Icon name={icon} /></span>
                  {label}
                </div>
                <div className="mt-2 text-2xl font-bold"><Kg value={value} /></div>
              </Panel>
            ))}
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            <Panel order={7}>
              <h2 className="mb-2 text-lg font-bold">{t('topOwners')}</h2>
              {top.length === 0 && <p className="text-stone-500">{t('noHistory')}</p>}
              <ul className="space-y-2">
                {top.map((c, i) => (
                  <li key={c.id}>
                    <Link to={`/customers/${c.id}`} className="block rounded-lg p-1 hover:bg-[#fbf1d6]" title={`${c.name}: ${c.walletKg} kg`}>
                      <div className="flex justify-between gap-3">
                        <span className="font-semibold">{c.name}</span>
                        <Kg value={c.walletKg} />
                      </div>
                      <div className="mt-1 h-2 rounded-full bg-[#f1e7cf]">
                        <div
                          className="grow-bar h-2 rounded-full bg-[#b97a12]"
                          // Bars compare customers with each other; the largest is full width.
                          style={{ width: `${new D(c.walletKg).div(top[0]!.walletKg).times(100).toFixed(2)}%`, animationDelay: `${600 + i * 90}ms` }}
                        />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel order={8}>
              <h2 className="mb-2 text-lg font-bold">{t('todayRates')}</h2>
              <ul className="divide-y divide-[#eee3c8]">
                {RATE_KINDS.map((kind) => (
                  <li key={kind} className="flex justify-between gap-3 py-1.5">
                    <span className="text-stone-600">{t(kind)}</span>
                    <span className="font-bold">
                      {rates.data?.rates[kind] ? <Rate value={rates.data.rates[kind]} /> : <span className="text-red-700">{t('notSet')}</span>}
                    </span>
                  </li>
                ))}
              </ul>
              <Link to="/rates" className="text-sm underline">{t('rates')}</Link>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
