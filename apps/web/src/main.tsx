import '@fontsource/noto-nastaliq-urdu/400.css';
import '@fontsource/noto-nastaliq-urdu/700.css';
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { AuthGate } from './auth';
import { DialogProvider } from './components/Dialog';
import { LanguageProvider } from './i18n';
import './index.css';

const queryClient: QueryClient = new QueryClient({
  defaultOptions: {
    // The server is on this LAN, so the browser's "offline" flag must not pause requests.
    queries: { retry: false, networkMode: 'always' },
    mutations: { networkMode: 'always' },
  },
  // Any saved change can affect balances and totals.
  mutationCache: new MutationCache({ onSuccess: () => queryClient.invalidateQueries() }),
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <DialogProvider>
            <AuthGate>
              <App />
            </AuthGate>
          </DialogProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </LanguageProvider>
  </StrictMode>,
);
