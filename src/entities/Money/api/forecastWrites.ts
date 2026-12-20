// What Forecast saves: payments moved to the days that were tried, on
// Dreda's own move write, and the cushion, in Dreda's settings/planDraft.

import { doc, serverTimestamp, setDoc, type DocumentReference } from 'firebase/firestore';
import { getFirebaseFirestore } from '@/src/core/shared/config/firebaseClient';
import type { PlannedPayment } from '../model/payments';
import { postponePayment } from './paymentWrites';

type Undo = (uid: string) => Promise<void>;

export const planDraftRef = (uid: string) => doc(getFirebaseFirestore(), 'users', uid, 'settings', 'planDraft') as DocumentReference<{ cushion?: number | null }>;

/** Moves every payment that was tried. If one cannot be moved, those before it go back. */
export async function keepMoves(uid: string, moves: { payment: PlannedPayment; to: Date }[]): Promise<Undo> {
  const undos: Undo[] = [];
  const back: Undo = async (u) => {
    for (const undo of [...undos].reverse()) await undo(u);
  };
  try {
    for (const m of moves) undos.push(await postponePayment(uid, m.payment, m.to));
  } catch (caught) {
    await back(uid);
    throw caught;
  }
  return back;
}

/** The least you want left at the end of a month; null goes back to a month of must-haves. */
export async function saveCushion(uid: string, cushion: number | null): Promise<void> {
  await setDoc(planDraftRef(uid), { cushion, updatedAt: serverTimestamp() } as never, { merge: true });
}
