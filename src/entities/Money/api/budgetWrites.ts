// What the Budget pages save, through Dreda's own methods (bucketBudget.ts,
// overspend.ts, moves.ts), so people moving across keep one history. Moves
// between baskets are never deleted: Undo marks them undone. Amounts come
// in as the app shows them (display currency).

import { serverTimestamp, setDoc } from 'firebase/firestore';
import { createTransferWithAggregation, type CreateBucketLineItemInput } from '@/src/core/shared/firestore/aggregation';
import { closeBucketMonth, createAllocation, editMonthLine, planItem, reopenBucketMonth, scheduleItem, skipItemMonth, unskipItemMonth, type EditScope } from '@/src/core/shared/firestore/bucketBudget';
import { planPatch } from '@/src/core/shared/budget/planPatch';
import type { CadenceBasket } from '@/src/core/shared/budget/cadence';
import type { BasketItemSource } from '../model/baskets';
import { datesPatch, type MoveScope } from '../model/moveDates';
import { convert, round2, type CurrencyContext } from '@/src/core/shared/firestore/currency';
import { resolveMove, undoResolution } from '@/src/core/shared/firestore/moves';
import { revertAllocation, settleOverspend, updateJustification } from '@/src/core/shared/firestore/overspend';
import { allocationRef } from '@/src/core/shared/firestore/refs';
import { guardWrite } from '@/src/core/shared/firestore/writeGuard';
import type { AllocationEndpoint, AllocationReason, MoveResolutionHow, OverspendAvoidability } from '@/src/core/shared/firestore/types';
import { takeFrom } from '../model/budgetMoves';
import { createBasket, saveBasketItem } from './basketWrites';

export interface NewMove {
  month: string;
  from: AllocationEndpoint;
  to: AllocationEndpoint;
  amount: number;
}

/** Undoes moves between baskets. Each stays in the history, marked undone. */
export async function undoMoves(uid: string, ids: string[]): Promise<void> {
  for (const id of ids) await revertAllocation(uid, id);
}

/** Records several moves, or none: if one fails, those before it are undone. */
async function recordAll(uid: string, writes: (() => Promise<string>)[]): Promise<string[]> {
  const ids: string[] = [];
  try {
    for (const write of writes) ids.push(await write());
  } catch (caught) {
    await Promise.allSettled(ids.map((id) => revertAllocation(uid, id)));
    throw caught;
  }
  return ids;
}

export async function saveMoves(uid: string, moves: NewMove[], reason: AllocationReason, ctx: CurrencyContext): Promise<string[]> {
  return recordAll(
    uid,
    moves.map((m) => () => createAllocation(uid, { ...m, currency: ctx.display, reason, note: '' }, ctx)),
  );
}

/**
 * "Take 129 000 from Everyday": a month ahead counts on money a wallet
 * already holds. Nothing moves now, so unlike createAllocation's savings
 * source this makes no transfer; the wallet is only named.
 */
async function promiseWrite(uid: string, walletId: string, m: Omit<NewMove, 'from'>, currency: string): Promise<string> {
  if (!(m.amount > 0)) throw new Error('Enter an amount greater than zero.');
  const id = crypto.randomUUID();
  await setDoc(allocationRef(uid, id), {
    month: m.month,
    months: [m.month],
    from: { kind: 'savings', accountId: walletId },
    to: m.to,
    amount: round2(m.amount),
    currency,
    reason: 'reallocate_leftover',
    note: '',
    justificationId: null,
    transferId: null,
    revertedAt: null,
    createdBy: uid,
    createdAt: serverTimestamp(),
  } as never);
  return id;
}
const promiseFromWallet = guardWrite('promiseFromWallet', promiseWrite);

export async function countOnWallet(uid: string, walletId: string, month: string, amount: number, places: { place: AllocationEndpoint; room: number }[], ctx: CurrencyContext): Promise<string[]> {
  return recordAll(
    uid,
    takeFrom(amount, places).map((p) => () => promiseFromWallet(uid, walletId, { month, to: p.place, amount: p.amount }, ctx.display)),
  );
}

export async function moveItemToMonth(uid: string, basketId: string, itemId: string, month: string): Promise<void> {
  await scheduleItem(uid, basketId, itemId, month);
}

export async function skipMonth(uid: string, basketId: string, itemIds: string[], month: string): Promise<void> {
  for (const id of itemIds) await skipItemMonth(uid, basketId, id, month);
}

export async function unskipMonth(uid: string, basketId: string, itemIds: string[], month: string): Promise<void> {
  for (const id of itemIds) await unskipItemMonth(uid, basketId, id, month);
}

/** A skipped item back in `month` (James, 26 December 2026): with its usual
 *  plan, or with `amount` for that month only. Undo skips it again. */
export async function bringBack(uid: string, basketId: string, item: BasketItemSource, month: string, amount: number | null, basket: CadenceBasket | null): Promise<(uid: string) => Promise<void>> {
  if (amount === null) await unskipItemMonth(uid, basketId, item.id, month);
  else await planItem(uid, basketId, item.id, planPatch(item, month, { amount, dueDay: null }, 'month', basket));
  return async (u) => {
    if (amount !== null) await planItem(u, basketId, item.id, { month, set: {}, clear: [`monthOverrides.${month}`], unskip: false });
    await skipItemMonth(u, basketId, item.id, month);
  };
}

/** One item's amount, this month only or from this month on. `amount` is for the whole month. */
export async function changeMonthAmount(
  uid: string,
  item: { bucketId: string; itemId: string; month: string; due: Date | null; recurring: boolean; occurrences: number; planned: number; currency: string },
  amount: number,
  scope: EditScope,
  ctx: CurrencyContext,
): Promise<void> {
  const own = (n: number) => round2(convert(n, ctx.display, item.currency, ctx.rates));
  // From now on, the plan is per time it happens; one month's own amount is the month's total.
  const each = scope === 'future' && item.occurrences > 1 ? amount / item.occurrences : amount;
  await editMonthLine(uid, item.bucketId, item.itemId, item.month, { amount: own(each) }, scope, { amount: own(item.planned), due: item.due, recurring: item.recurring });
}

export interface WhyInput {
  later: boolean;
  avoidability: OverspendAvoidability;
  note: string;
}

/** "Why did it happen?": explains an overspend. It says nothing about where
 *  the money came from, so what was not covered stays uncovered. */
export async function explainOverspend(uid: string, item: { bucketId: string; itemId: string; month: string; over: number; toCover: number }, why: WhyInput, savedId: string | null, ctx: CurrencyContext): Promise<void> {
  const awareness = why.later ? 'discovered_later' : 'conscious';
  const noticedOn = why.later ? new Date() : null;
  if (savedId) {
    await updateJustification(uid, savedId, { reason: 'other', awareness, avoidability: why.avoidability, note: why.note, noticedOn });
    return;
  }
  await settleOverspend(
    uid,
    {
      month: item.month,
      bucketId: item.bucketId,
      itemId: item.itemId,
      currency: ctx.display,
      overspendAmount: item.over,
      moves: [],
      externalSources: item.toCover > 0 ? [{ source: 'not_covered', amount: item.toCover }] : [],
      items: [{ itemId: item.itemId, overspend: item.over, covered: round2(Math.max(0, item.over - item.toCover)), external: 0, uncovered: item.toCover }],
      reason: 'other',
      awareness,
      noticedOn,
      avoidability: why.avoidability,
      note: why.note,
      followsUp: [],
    },
    ctx,
  );
}

export async function closeBasketMonth(uid: string, basketId: string, month: string, note: string): Promise<void> {
  await closeBucketMonth(uid, basketId, month, note);
}

export async function reopenBasketMonth(uid: string, basketId: string, month: string): Promise<void> {
  await reopenBucketMonth(uid, basketId, month);
}

/** A one-time expense, in the One-time basket (made the first time it is needed). */
export async function addOneTime(uid: string, basket: { id: string; kind?: 'Fixed' | 'Variable' } | null, item: CreateBucketLineItemInput, month: string, ctx: CurrencyContext): Promise<void> {
  // Once, whatever the basket's own rhythm: next month starts with an empty one.
  const once: CreateBucketLineItemInput = { ...item, recurrence: { frequency: 'Once', interval: 1 } };
  if (basket) {
    await saveBasketItem(uid, basket.id, basket.kind ?? 'Fixed', null, once);
    return;
  }
  await createBasket(uid, { name: 'One-time', description: 'Extras for one month', deadline: null, currency: ctx.display, kind: 'Fixed', type: 'Expense', cadence: 'Monthly', repeats: 'monthly', startMonth: month }, [once]);
}

export interface RecordMoveInput {
  fromId: string;
  toId: string;
  amount: number;
  charge: number;
  date: Date;
  month: string;
  savings: boolean;
  /** The basket items it pays, so the move counts against them. */
  items: { bucketId: string; itemId: string; left: number }[];
}

/** A real transfer. Split over the basket items it pays, with the charge on the first part. */
async function recordWalletMoveWrite(uid: string, m: RecordMoveInput): Promise<void> {
  const linked = takeFrom(
    m.amount,
    m.items.map((i) => ({ place: i, room: i.left })),
  ).map((p) => ({ item: p.place as (typeof m.items)[number] | null, amount: p.amount }));
  const rest = round2(m.amount - linked.reduce((s, p) => s + p.amount, 0));
  const last = linked[linked.length - 1];
  if (rest > 0 && last) last.amount = round2(last.amount + rest);
  else if (rest > 0) linked.push({ item: null, amount: rest });
  for (const [n, p] of linked.entries())
    await createTransferWithAggregation({
      id: crypto.randomUUID(),
      date: m.date,
      description: '',
      fromAccountId: m.fromId,
      toAccountId: m.toId,
      amount: p.amount,
      charges: n === 0 ? m.charge : 0,
      kind: m.savings ? 'Wallet to savings' : 'Wallet to wallet',
      createdBy: uid,
      forMonth: m.month,
      ...(p.item ? { bucketItem: { bucketId: p.item.bucketId, itemId: p.item.itemId } } : {}),
    });
}

/** Guarded: the parts have fresh ids, so a double tap would otherwise move the money twice. */
export const recordWalletMove = guardWrite('recordWalletMove', recordWalletMoveWrite);

export async function settleMove(uid: string, m: { fromId: string; toId: string; month: string; amount: number; how: MoveResolutionHow }): Promise<string> {
  return resolveMove(uid, { fromWalletId: m.fromId, toWalletId: m.toId, month: m.month, how: m.how, amount: m.amount, itemIds: [] });
}

export async function unsettleMove(uid: string, ids: string[]): Promise<void> {
  for (const id of ids) await undoResolution(uid, id);
}

/** Items moved to `day` of `month`, for that month or from it on (James, 27 December 2026). */
export async function moveItemDates(uid: string, basketId: string, items: BasketItemSource[], month: string, day: number, scope: MoveScope, basket: CadenceBasket | null): Promise<void> {
  for (const item of items) await planItem(uid, basketId, item.id, datesPatch(item, month, day, scope, basket));
}
