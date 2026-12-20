'use client';

// Runs one wallet write with the signed-in person and their currencies,
// keeping "busy" and the error to show. The preview writes nothing and
// gives back null, so a screen can still show what would happen.

import { useCallback, useState } from 'react';
import { useCurrencyContext } from '@/src/core/shared/firestore/queries';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';

export function useWalletWriter() {
  const { user } = useFirebaseUser();
  const { ctx } = useCurrencyContext();
  const preview = usePreview();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async <T,>(write: (uid: string, ctx: CurrencyContext) => Promise<T>): Promise<{ ok: boolean; value: T | null }> => {
      setBusy(true);
      setError(null);
      try {
        if (preview) return { ok: true, value: null };
        if (!user) throw new Error('Sign in again to save this.');
        return { ok: true, value: await write(user.uid, ctx) };
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Something went wrong. Try again.');
        return { ok: false, value: null };
      } finally {
        setBusy(false);
      }
    },
    [preview, user, ctx],
  );

  return { run, busy, error, clearError: () => setError(null), preview, baseCurrency: ctx.base };
}
