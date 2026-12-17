import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api, setAuthLostHandler } from './api';
import { Chakki, Splash } from './components/Chakki';
import { useI18n } from './i18n';
import type { Settings } from './settings';
import { Button, Card, ErrorNote, Field } from './ui';

interface Status {
  needsSetup: boolean;
  setupKeyRequired: boolean;
  user: { username: string } | null;
  locked: boolean;
}

const pin = z.string().regex(/^\d{4,6}$/, 'badPin');
const schemas = {
  setup: z.object({ username: z.string().trim().min(3, 'short'), password: z.string().min(8, 'short'), pin }),
  login: z.object({ username: z.string().trim().min(3, 'short'), password: z.string().min(1, 'required') }),
  unlock: z.object({ pin }),
};

function Screen({ mode, onDone, askKey = false }: { mode: keyof typeof schemas; onDone: () => void; askKey?: boolean }) {
  const { t, toggle } = useI18n();
  const form = useForm<Record<string, string>>({
    resolver: zodResolver((askKey ? schemas.setup.extend({ setupKey: z.string().trim().min(1, 'required') }) : schemas[mode]) as any),
  });
  const submit = useMutation({
    mutationFn: (values: Record<string, string>) => api(`/auth/${mode}`, { body: values }),
    onSuccess: onDone,
    onError: () => mode === 'unlock' && form.reset(),
  });
  const logout = useMutation({ mutationFn: () => api('/auth/logout', { method: 'POST' }), onSuccess: onDone });
  const errors = form.formState.errors as Record<string, { message?: string } | undefined>;
  const field = (name: string, type: string, label: string) => (
    <Field
      key={name}
      type={type}
      label={label}
      error={errors[name]?.message}
      inputMode={name === 'pin' ? 'numeric' : undefined}
      autoFocus={name === (mode === 'unlock' ? 'pin' : 'username')}
      {...form.register(name)}
    />
  );
  const title = { setup: t('setupTitle'), login: t('loginTitle'), unlock: t('lockedTitle') }[mode];

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#163a31] to-[#0b1f1a] p-4">
      <Card className="w-full max-w-sm !p-6">
        <Chakki className="mx-auto size-28" />
        <h1 className="mb-4 text-2xl font-bold">{title}</h1>
        <form className="space-y-4" onSubmit={form.handleSubmit((v) => submit.mutate(v))}>
          {mode !== 'unlock' && field('username', 'text', t('username'))}
          {mode !== 'unlock' && field('password', 'password', t('password'))}
          {mode !== 'login' && field('pin', 'password', t('pin'))}
          {askKey && field('setupKey', 'password', t('setupKey'))}
          <ErrorNote error={submit.error} />
          <Button type="submit" tone="primary" className="w-full" disabled={submit.isPending}>
            {mode === 'unlock' ? t('unlock') : mode === 'setup' ? t('create') : t('loginTitle')}
          </Button>
        </form>
        <div className="mt-4 flex justify-between text-sm">
          <button type="button" onClick={toggle} className="underline">{t('language')}</button>
          {mode === 'unlock' && (
            <button type="button" onClick={() => logout.mutate()} className="underline">{t('logout')}</button>
          )}
        </div>
      </Card>
    </main>
  );
}

export function AuthGate({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const status = useQuery({ queryKey: ['auth'], queryFn: () => api<Status>('/auth/status') });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['auth'] });
  const unlocked = !!status.data?.user && !status.data.locked;

  useEffect(() => setAuthLostHandler(refresh));

  // Long enough for the mill to be seen turning when the app starts.
  const [started, setStarted] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setStarted(true), 1200);
    return () => window.clearTimeout(timer);
  }, []);

  // Lock the screen after the idle time chosen in Settings.
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api<Settings>('/settings'), enabled: unlocked });
  const idleMs = (settings.data?.idle_lock_minutes ?? 5) * 60 * 1000;
  useEffect(() => {
    if (!unlocked) return;
    let timer: number;
    const restart = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void api('/auth/lock', { method: 'POST' }).then(refresh), idleMs);
    };
    const events = ['pointerdown', 'keydown', 'wheel'] as const;
    events.forEach((e) => window.addEventListener(e, restart));
    restart();
    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, restart));
    };
  }, [unlocked, idleMs]);

  if (status.isPending || !started) return <Splash />;
  if (status.isError) {
    return (
      <div className="mx-auto max-w-sm p-8">
        <ErrorNote error={status.error} />
      </div>
    );
  }
  if (status.data.needsSetup) return <Screen key="setup" mode="setup" askKey={status.data.setupKeyRequired} onDone={refresh} />;
  if (!status.data.user) return <Screen key="login" mode="login" onDone={refresh} />;
  if (status.data.locked) return <Screen key="unlock" mode="unlock" onDone={refresh} />;
  return children;
}
