import { useIsFetching, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { api } from '../api';
import { useI18n } from '../i18n';
import { useSettings } from '../settings';
import { PageVeil } from './Chakki';
import { GlobalSearch } from './GlobalSearch';
import { Icon, type IconName } from './Icon';
import { PAGES } from './pages';

/** Each menu row plus its gap, so the highlight can slide to it. */
const ROW_REM = 3;

function Menu({ narrow = false, onPick }: { narrow?: boolean; onPick?: () => void }) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const active = PAGES.findIndex((p) => (p.to === '/' ? pathname === '/' : pathname.startsWith(p.to)));
  return (
    <nav className="relative flex flex-col gap-1">
      {active >= 0 && (
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 h-11 rounded-xl bg-gradient-to-r from-[#e9a91f] to-[#f6c65a] shadow-lg transition-transform duration-500 ease-[cubic-bezier(.34,1.4,.5,1)]"
          style={{ transform: `translateY(${active * ROW_REM}rem)` }}
        />
      )}
      {PAGES.map((p, i) => (
        <NavLink
          key={p.to}
          to={p.to}
          end={p.to === '/'}
          onClick={onPick}
          title={narrow ? t(p.word) : undefined}
          style={{ animationDelay: `${i * 45}ms` }}
          className={({ isActive }) =>
            `menu-item group relative flex h-11 items-center gap-3 rounded-xl px-3 leading-normal font-semibold transition-colors ${narrow ? 'justify-center' : ''} ${
              isActive ? 'text-[#2b1d00]' : 'text-[#cfe0d6] hover:bg-white/10 hover:text-white'
            }`
          }
        >
          <span className="transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"><Icon name={p.icon} /></span>
          <span className={narrow ? 'sr-only' : 'truncate'}>{t(p.word)}</span>
        </NavLink>
      ))}
    </nav>
  );
}

function Brand({ narrow = false }: { narrow?: boolean }) {
  const { t } = useI18n();
  const shop = useSettings()?.shop_name;
  return (
    <Link to="/" className={`flex items-center gap-3 ${narrow ? 'justify-center' : ''}`}>
      <span className="rounded-2xl bg-[#e9a91f] p-2 text-[#2b1d00]"><Icon name="grind" className="spin-slow size-6" /></span>
      <span className={narrow ? 'sr-only' : 'min-w-0'}>
        <span className="block truncate text-lg font-bold text-[#f6f1e2]">{t('appName')}</span>
        {shop && <span className="block truncate text-xs text-[#9dbaae]">{shop}</span>}
      </span>
    </Link>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { t, toggle } = useI18n();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const fetching = useIsFetching();
  const [drawer, setDrawer] = useState(false);
  const [searching, setSearching] = useState(false);
  const [narrow, setNarrow] = useState(() => localStorage.getItem('menuNarrow') === '1');
  const session = useMutation({
    mutationFn: (action: 'lock' | 'logout') => api(`/auth/${action}`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['auth'] }),
  });

  useEffect(() => localStorage.setItem('menuNarrow', narrow ? '1' : '0'), [narrow]);
  useEffect(() => {
    window.scrollTo(0, 0);
    setDrawer(false);
    setSearching(false);
  }, [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearching(true);
      }
      if (e.key === 'Escape') {
        setSearching(false);
        setDrawer(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const tool = (icon: IconName, label: string, onClick: () => void, narrowed = false) => (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className={`flex h-10 shrink-0 items-center gap-3 rounded-xl px-3 text-sm leading-normal text-[#cfe0d6] transition-colors hover:bg-white/10 hover:text-white ${narrowed ? 'justify-center' : ''}`}
    >
      <Icon name={icon} />
      <span className={narrowed ? 'sr-only' : ''}>{label}</span>
    </button>
  );
  const tools = (narrowed: boolean) => (
    <div className="flex flex-col border-t border-white/10 pt-2">
      {tool('globe', t('language'), toggle, narrowed)}
      {tool('lock', t('lock'), () => session.mutate('lock'), narrowed)}
      {tool('out', t('logout'), () => session.mutate('logout'), narrowed)}
    </div>
  );
  const panel = 'flex flex-col gap-4 overflow-y-auto overflow-x-hidden bg-gradient-to-b from-[#163a31] to-[#0b1f1a] p-3';
  const round = 'rounded-xl p-2 text-[#cfe0d6] hover:bg-white/10';

  return (
    <>
      {fetching > 0 && (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-1 overflow-hidden print:hidden" aria-hidden>
          <div className="loading-bar h-full w-1/3 bg-[#e9a91f]" />
        </div>
      )}

      {/* desktop sidebar */}
      <aside className={`${panel} fixed inset-y-0 start-0 z-30 hidden transition-[width] duration-300 md:flex print:!hidden ${narrow ? 'w-20' : 'w-60'}`}>
        <Brand narrow={narrow} />
        {tool('search', t('searchShort'), () => setSearching(true), narrow)}
        <Menu narrow={narrow} />
        <span className="flex-1" />
        {tools(narrow)}
        <button type="button" onClick={() => setNarrow(!narrow)} aria-label={t('collapse')} aria-pressed={narrow} className={`${round} self-center`}>
          <Icon name="chevron" className={`size-5 transition-transform duration-300 ${narrow ? 'rotate-180 rtl:rotate-0' : 'rtl:rotate-180'}`} />
        </button>
      </aside>

      {/* phone top bar */}
      <header className="sticky top-0 z-20 flex items-center gap-1 bg-[#163a31] px-2 py-2 md:hidden print:hidden">
        <button type="button" className={round} aria-label={t('menu')} onClick={() => setDrawer(true)}><Icon name="menu" className="size-6" /></button>
        <span className="flex-1 truncate font-bold text-[#f6f1e2]">{t('appName')}</span>
        <button type="button" className={round} aria-label={t('searchShort')} onClick={() => setSearching(true)}><Icon name="search" /></button>
        <button type="button" className={round} aria-label={t('lock')} onClick={() => session.mutate('lock')}><Icon name="lock" /></button>
      </header>

      {/* phone drawer */}
      <div className={`fixed inset-0 z-40 transition-[visibility] duration-300 md:hidden print:hidden ${drawer ? 'visible' : 'invisible'}`}>
        <div className={`absolute inset-0 bg-black/50 transition-opacity duration-300 ${drawer ? 'opacity-100' : 'opacity-0'}`} onClick={() => setDrawer(false)} />
        <aside className={`${panel} absolute inset-y-0 start-0 w-72 max-w-[85vw] transition-transform duration-300 ease-out ${drawer ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full'}`}>
          <div className="flex items-center justify-between">
            <Brand />
            <button type="button" className={round} aria-label={t('close')} onClick={() => setDrawer(false)}><Icon name="close" /></button>
          </div>
          {/* Remounted on opening so the rows slide in again. */}
          <Menu key={String(drawer)} onPick={() => setDrawer(false)} />
          <span className="flex-1" />
          {tools(false)}
        </aside>
      </div>

      <div className={`transition-[margin] duration-300 print:!m-0 ${narrow ? 'md:ms-20' : 'md:ms-60'}`}>
        <PageVeil key={`veil-${pathname}`} />
        <main key={pathname} className="page-in mx-auto max-w-5xl p-3 pb-28 sm:p-5 sm:pb-28 md:pb-8 print:max-w-none print:p-0">
          {children}
        </main>
      </div>

      {/* phone bottom bar */}
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-[#e7dcc3] bg-[#fffdf7]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden">
        {PAGES.filter((p) => p.tab).map((p) => (
          <NavLink
            key={p.to}
            to={p.to}
            end={p.to === '/'}
            className={({ isActive }) => `flex min-w-0 flex-col items-center gap-0.5 py-1.5 text-[11px] leading-normal font-semibold ${isActive ? 'text-[#1f4a3e]' : 'text-stone-500'}`}
          >
            {({ isActive }) => (
              <>
                <span className={`rounded-full px-4 py-1 transition-all duration-300 ${isActive ? '-translate-y-0.5 bg-[#f6d77e]' : ''}`}><Icon name={p.icon} /></span>
                <span className="max-w-full truncate px-0.5">{t(p.short ?? p.word)}</span>
              </>
            )}
          </NavLink>
        ))}
        <button type="button" onClick={() => setDrawer(true)} className="flex flex-col items-center gap-0.5 py-1.5 text-[11px] leading-normal font-semibold text-stone-500">
          <span className="px-4 py-1"><Icon name="menu" /></span>
          {t('menu')}
        </button>
      </nav>

      {searching && (
        <div className="fixed inset-0 z-50 bg-black/50 p-3 pt-[10vh] print:hidden" onClick={(e) => e.target === e.currentTarget && setSearching(false)}>
          <div className="pop mx-auto max-w-xl">
            <GlobalSearch autoFocus onDone={() => setSearching(false)} />
          </div>
        </div>
      )}
    </>
  );
}
