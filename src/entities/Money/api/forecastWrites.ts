// What Forecast saves: payments moved to the days that were tried, and the
// cushion, which the ledger keeps.

import { openLedger } from '@/src/core/ledger/client';
import type { PlannedPayment } from '../model/payments';
import type { Undo } from './ledgerDraft';
import { postponeAll } from './paymentWrites';

export const keepMoves = (uid: string, moves: { payment: PlannedPayment; to: Date }[]): Promise<Undo> => postponeAll(uid, moves);

/** The least you want left at the end of a month; null goes back to a month of must-haves. */
export async function saveCushion(_uid: string, cushion: number | null): Promise<void> {
  await openLedger().store.saveLedger({ cushion });
}
