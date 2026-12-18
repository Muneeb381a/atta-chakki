import { Route, Routes, useLocation } from 'react-router';
import { Shell } from './components/Shell';
import { CorrectEntry } from './pages/Correct';
import { CustomerProfile } from './pages/CustomerProfile';
import { Cash } from './pages/Cash';
import { Customers } from './pages/Customers';
import { Dashboard } from './pages/Dashboard';
import { DepositPage, GrindPage, IssuePage, PisaiPage, ReturnPage } from './pages/entries';
import { Rates } from './pages/Rates';
import { Records } from './pages/Records';
import { Reports } from './pages/Reports';
import { StatementPage } from './pages/Statement';
import { WheatBank } from './pages/WheatBank';
import { SettingsPage } from './pages/Settings';

export function App() {
  const location = useLocation();
  return (
    <Shell>
      {/* Keyed so that opening another form never keeps the previous one's values. */}
      <Routes key={location.pathname}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/bank" element={<WheatBank />} />
        <Route path="/customers" element={<Customers />} />
        <Route path="/customers/:id" element={<CustomerProfile />} />
        <Route path="/customers/:id/deposit" element={<DepositPage />} />
        <Route path="/customers/:id/issue" element={<IssuePage />} />
        <Route path="/customers/:id/return" element={<ReturnPage />} />
        <Route path="/customers/:id/grind" element={<GrindPage />} />
        <Route path="/pisai" element={<PisaiPage />} />
        <Route path="/correct/:kind/:id" element={<CorrectEntry />} />
        <Route path="/records" element={<Records />} />
        <Route path="/rates" element={<Rates />} />
        <Route path="/cash" element={<Cash />} />
        <Route path="/reports/:tab?" element={<Reports />} />
        <Route path="/customers/:id/statement" element={<StatementPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Dashboard />} />
      </Routes>
    </Shell>
  );
}
