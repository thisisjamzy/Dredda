// Reconciling and reverting, with Dreda's own writes
// (core/shared/firestore/unaccountedBalance.ts).

import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { performReconciliation, previewRevertReconciliation, revertReconciliation } from '@/src/core/shared/firestore/unaccountedBalance';

/** Sets each counted wallet to what was counted; the gap goes to unaccounted money. */
export const reconcileWallets = (uid: string, reported: Record<string, number>) => performReconciliation(uid, reported);

export interface RevertWords {
  /** Entries logged after the check, which reverting deletes. */
  entries: number;
  /** Later checks undone with it. */
  laterChecks: number;
  wallets: number;
}

export async function revertPreview(uid: string, id: string): Promise<RevertWords> {
  const plan = await previewRevertReconciliation(uid, id);
  return { entries: plan.entries.length, laterChecks: Math.max(0, plan.checkIds.length - 1), wallets: plan.balances.length };
}

export const revertCheck = (uid: string, id: string, ctx: CurrencyContext) => revertReconciliation(uid, id, ctx);
