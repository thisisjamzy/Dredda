'use client';

// Deletes transactions and transfers with Dreda's own write functions,
// which give each wallet its money back and take the amount off its basket
// and month figures in the same step. One at a time, as Dreda does, so the
// writes to one wallet never contend. The preview writes nothing.

import { useState } from 'react';
import { deleteTransactionWithAggregation, deleteTransferWithAggregation } from '@/src/core/shared/firestore/aggregation';
import { useCurrencyContext } from '@/src/core/shared/firestore/queries';
import { guardWrite } from '@/src/core/shared/firestore/writeGuard';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import type { LedgerRow } from '@/src/entities/Money';

const deleteTransaction = guardWrite('deleteTransaction', deleteTransactionWithAggregation);
const deleteTransfer = guardWrite('deleteTransfer', deleteTransferWithAggregation);

export function useDeleteEntries() {
  const { user } = useFirebaseUser();
  const { ctx } = useCurrencyContext();
  const preview = usePreview();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(rows: Pick<LedgerRow, 'id' | 'record'>[]): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setError(null);
    let done = 0;
    try {
      if (!preview) {
        if (!user) throw new Error('Sign in again to delete.');
        for (const row of rows) {
          if (row.record === 'transfer') await deleteTransfer(user.uid, row.id);
          else await deleteTransaction(user.uid, row.id, ctx);
          done += 1;
        }
      }
      return true;
    } catch (caught) {
      const why = caught instanceof Error ? caught.message : 'Something went wrong.';
      setError(done > 0 ? `${done} of ${rows.length} were deleted, then this stopped: ${why}` : why);
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { run, busy, error, clearError: () => setError(null) };
}
