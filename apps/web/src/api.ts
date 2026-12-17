export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: any,
  ) {
    super(message);
  }
}

let onAuthLost: () => void = () => {};
export const setAuthLostHandler = (handler: () => void) => {
  onAuthLost = handler;
};

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
      headers: options.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, 'OFFLINE', 'Server not reachable');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Session ended or screen locked somewhere else: let the gate show the right screen.
    if (res.status === 423 || data.error === 'NOT_LOGGED_IN') onAuthLost();
    throw new ApiError(res.status, data.error ?? 'SERVER_ERROR', data.message ?? 'Something went wrong', data.details);
  }
  return data as T;
}

export interface Customer {
  id: number;
  name: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  walletKg: string;
  archivedAt: string | null;
}

export type RateKind = 'wheat' | 'atta' | 'safai_fee' | 'pisai_saaf' | 'pisai_ghair_saaf';
export interface CurrentRates {
  date: string;
  rates: Partial<Record<RateKind, string>>;
  missing: RateKind[];
}
