'use client';

import { amount, linkPayments, useWalletWriter, type Done, type PaymentMatch } from '@/src/entities/Money';

/** Links the payments somebody confirmed, and says so with an Undo. */
export function useLinkPayments(onDone: Done) {
  const { run, busy, error } = useWalletWriter();
  const link = async (list: PaymentMatch[]) => {
    const { ok, value } = await run((uid, ctx) => linkPayments(uid, list.map((m) => ({ id: m.id, item: { bucketId: m.bucketId, itemId: m.itemId } })), ctx));
    if (ok) onDone(list.length === 1 ? `${amount(list[0].amount)} linked to ${list[0].itemName}` : `${list.length} payments linked`, value ?? undefined);
    return ok;
  };
  return { link, busy, error };
}
