import { useMutation, useQueryClient } from '@tanstack/react-query';
import { NavLink, Route, Routes, useLocation } from 'react-router';
import { api } from './api';
import { useI18n } from './i18n';
import { CorrectEntry } from './pages/Correct';
import { CustomerProfile } from './pages/CustomerProfile';
import { Cash } from './pages/Cash';
import { Customers } from './pages/Customers';
import { Dashboard } from './pages/Dashboard';
import { DepositPage, IssuePage, PisaiPage, ReturnPage } from './pages/entries';
import { Rates } from './pages/Rates';
import { Reports } from './pages/Reports';
import { StatementPage } from './pages/Statement';
import { WheatBank } from './pages/WheatBank';
import { SettingsPage } from './pages/Settings';

export function App() {
  const { t, toggle } = useI18n();
  const queryClient = useQueryClient();
  const location = useLocation();
  const session = useMutation({
    mutationFn: (action: 'lock' | 'logout') => api(`/auth/${action}`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['auth'] }),
  });
  const link = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-2 py-2 font-semibold ${isActive ? 'bg-amber-700 text-white' : 'hover:bg-stone-200'}`;
  const small = 'rounded-lg px-2 py-2 text-sm hover:bg-stone-200';

  return (
    <>
      <nav className="flex flex-wrap items-center gap-1 border-b border-stone-200 bg-white p-2 print:hidden">
        <span className="me-2 text-xl font-bold text-amber-800">{t('appName')}</span>
        <NavLink to="/" end className={link}>{t('dashboard')}</NavLink>
        <NavLink to="/bank" className={link}>{t('wheatBank')}</NavLink>
        <NavLink to="/customers" className={link}>{t('customers')}</NavLink>
        <NavLink to="/pisai" className={link}>{t('pisai')}</NavLink>
        <NavLink to="/rates" className={link}>{t('rates')}</NavLink>
        <NavLink to="/cash" className={link}>{t('cashRegister')}</NavLink>
        <NavLink to="/reports" className={link}>{t('reports')}</NavLink>
        <NavLink to="/settings" className={link}>{t('settings')}</NavLink>
        <span className="flex-1" />
        <button type="button" className={small} onClick={toggle}>{t('language')}</button>
        <button type="button" className={small} onClick={() => session.mutate('lock')}>{t('lock')}</button>
        <button type="button" className={small} onClick={() => session.mutate('logout')}>{t('logout')}</button>
      </nav>
      <main className="mx-auto max-w-4xl p-4">
        {/* Keyed so that opening another form never keeps the previous one's values. */}
        <Routes key={location.pathname}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/bank" element={<WheatBank />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/customers/:id" element={<CustomerProfile />} />
          <Route path="/customers/:id/deposit" element={<DepositPage />} />
          <Route path="/customers/:id/issue" element={<IssuePage />} />
          <Route path="/customers/:id/return" element={<ReturnPage />} />
          <Route path="/pisai" element={<PisaiPage />} />
          <Route path="/correct/:kind/:id" element={<CorrectEntry />} />
          <Route path="/rates" element={<Rates />} />
          <Route path="/cash" element={<Cash />} />
          <Route path="/reports/:tab?" element={<Reports />} />
          <Route path="/customers/:id/statement" element={<StatementPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Dashboard />} />
        </Routes>
      </main>
    </>
  );
}
