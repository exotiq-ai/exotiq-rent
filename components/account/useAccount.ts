'use client';

import { useCallback, useEffect, useState } from 'react';

export type AccountState = { loaded: boolean; enabled: boolean; demo: boolean; email: string | null };

/** Who is signed in (renter accounts, 2026-12-02). Asks the server once on mount; refresh() asks again. */
export function useAccount(): AccountState & { refresh: () => Promise<void>; setEmail: (email: string | null) => void } {
  const [state, setState] = useState<AccountState>({ loaded: false, enabled: false, demo: false, email: null });
  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/account/me', { cache: 'no-store' });
      const body = (await res.json()) as { enabled?: boolean; demo?: boolean; email?: string | null };
      setState({ loaded: true, enabled: Boolean(body.enabled), demo: Boolean(body.demo), email: body.email ?? null });
    } catch {
      setState((current) => ({ ...current, loaded: true }));
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const setEmail = useCallback((email: string | null) => setState((current) => ({ ...current, email })), []);
  return { ...state, refresh, setEmail };
}

export async function signOut(): Promise<void> {
  await fetch('/api/account/sign-out', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
}
