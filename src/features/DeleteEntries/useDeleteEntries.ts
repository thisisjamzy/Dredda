'use client';

// Deletes entries. Each wallet gets its money back and everything worked out
// from them follows. They stay in the history, so Undo brings them back.
// The preview writes nothing.

import { useState } from 'react';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { deleteEntries, type LedgerRow } from '@/src/entities/Money';
import { usePreview } from '@/src/shared/lib/usePreview';

export function useDeleteEntries() {
  const { user } = useFirebaseUser();
  const preview = usePreview();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** False when it did not work; otherwise how to undo it. */
  async function run(rows: Pick<LedgerRow, 'id' | 'record'>[]): Promise<false | (() => Promise<void>)> {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      if (preview) return async () => {};
      if (!user) throw new Error('Sign in again to delete.');
      return await deleteEntries(rows.map((r) => r.id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { run, busy, error, clearError: () => setError(null) };
}
