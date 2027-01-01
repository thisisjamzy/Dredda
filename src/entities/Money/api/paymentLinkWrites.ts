// Linking an entry already recorded to the line it paid for, and to the
// income that line is paid from. Its amount, day and wallet stay, so no
// balance moves. Undo puts it back as it was.

import { inForce } from '@/src/core/ledger';
import { Refused } from '@/src/core/ledger/store';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { investedLine } from './basketWrites';
import { Draft, forAmountOf, sourceLine, type Undo } from './ledgerDraft';

type Line = { bucketId: string; itemId: string };

export interface PaymentTarget {
  item: Line | null;
  /** 'plan': whatever its line is planned from. An income's id, or null for none of them. */
  income: 'plan' | string | null;
}

function link(d: Draft, id: string, to: PaymentTarget): void {
  const e = d.entryOf(id);
  if (e.status === 'deleted') throw new Refused('This payment is not there any more.');
  const item = to.item ? d.itemOf(to.item.itemId) : null;
  if (item?.visibility === 'deleted') throw new Refused('That item is not there any more.');
  if (e.type === 'in' && !e.refund) {
    // Money in comes from a line.
    d.setEntry(id, { sourceItemId: item?.id ?? (to.income && to.income !== 'plan' ? sourceLine(d, to.income) : null), incomeKind: item ? null : (e.incomeKind ?? 'earned') });
    return;
  }
  if (item) investedLine(d, item.id);
  // Following the plan is not a source of its own unless one income pays for all of it.
  const plan = item ? (inForce(item.paidBy, e.day)?.by ?? []) : [];
  const source = to.income === 'plan' ? { sourceItemId: plan.length === 1 ? plan[0].itemId : null, sourceHow: plan.length === 1 ? ('item' as const) : null } : { sourceItemId: sourceLine(d, to.income), sourceHow: to.income ? ('chosen' as const) : null };
  const wallet = e.fromWalletId;
  d.setEntry(id, { forItemId: item?.id ?? null, forAmount: forAmountOf(d, wallet, item?.id ?? null, e.amount, e.day), ...source, ...(item ? { unplannedWhy: null } : {}) });
}

/** Links one payment to a planned line, an income, or neither. */
export async function linkPayment(_uid: string, id: string, to: PaymentTarget, _ctx?: Pick<CurrencyContext, 'base'>): Promise<Undo> {
  const d = new Draft();
  link(d, id, to);
  return d.save();
}

/** Links several payments, each to the line confirmed for it, all of them or none. */
export async function linkPayments(_uid: string, list: { id: string; item: Line }[], _ctx?: Pick<CurrencyContext, 'base'>): Promise<Undo> {
  const d = new Draft();
  for (const l of list) link(d, l.id, { item: l.item, income: 'plan' });
  return d.save();
}
