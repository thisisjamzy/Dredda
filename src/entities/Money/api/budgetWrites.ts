// What the Budget pages save. Plans moved between lines are never deleted:
// Undo marks them undone. Amounts come in as the app shows them (display
// currency).

import { makeChange } from '@/src/core/ledger';
import { openLedger } from '@/src/core/ledger/client';
import { Refused } from '@/src/core/ledger/store';
import type { CadenceBasket } from '@/src/core/shared/budget/cadence';
import { convert, round2, type CurrencyContext } from '@/src/core/shared/firestore/currency';
import { guardWrite } from '@/src/core/shared/firestore/writeGuard';
import type { AllocationEndpoint, AllocationReason, MoveResolutionHow, OverspendAvoidability } from '@/src/core/shared/firestore/types';
import type { BasketItemSource } from '../model/baskets';
import type { MoveScope } from '../model/moveDates';
import { takeFrom } from '../model/budgetMoves';
import { makeBasketIn, type CreateBucketLineItemInput } from './basketWrites';
import { dayFromDate, Draft, inCurrency, when, type Undo } from './ledgerDraft';
import { addLine, moveDay, setPlan, skip, unskip, type LineInput } from './planDraft';

type EditScope = 'month' | 'future';

export interface NewMove {
  month: string;
  from: AllocationEndpoint;
  to: AllocationEndpoint;
  amount: number;
}

/** Undoes plans moved between lines. Each stays in the history, marked undone. */
export async function undoMoves(_uid: string, ids: string[]): Promise<void> {
  const d = new Draft();
  for (const id of ids) {
    const c = d.changeOf(id);
    d.undoChange(id);
    // One that came out of savings moved real money with it.
    if (c?.entryId && d.book.active.some((e) => e.id === c.entryId)) d.removeEntry(c.entryId);
  }
  await d.save();
}

/** In the home currency, which plans moved are kept in. */
const home = (n: number, ctx: CurrencyContext) => round2(convert(n, ctx.display, ctx.base, ctx.rates));

function movePlan(d: Draft, m: NewMove, reason: string, ctx: CurrencyContext, more: { wallet?: string } = {}): string {
  if (!(m.amount > 0)) throw new Refused('Enter an amount greater than zero.');
  const id = crypto.randomUUID();
  const [from, to] = [m.from.kind === 'item' ? m.from : null, m.to.kind === 'item' ? m.to : null];
  const wallet = more.wallet ?? (m.from.kind === 'savings' ? m.from.accountId : null);
  d.setChange({ id, kind: 'plan_moved', itemId: from?.itemId ?? null, from: from?.month ?? m.month, toItemId: to?.itemId ?? null, toPeriod: to?.month ?? m.month, amount: home(m.amount, ctx), reason, answers: wallet ? { walletId: wallet } : null } as Parameters<typeof makeChange>[0]);
  return id;
}

export async function saveMoves(_uid: string, moves: NewMove[], reason: AllocationReason, ctx: CurrencyContext): Promise<string[]> {
  const d = new Draft();
  const ids = moves.map((m) => movePlan(d, m, reason, ctx));
  await d.save();
  return ids;
}

/**
 * "Take 129 000 from Everyday": a month ahead counts on money a wallet
 * already holds. Nothing moves now; the wallet is only named.
 */
export async function countOnWallet(_uid: string, walletId: string, month: string, amount: number, places: { place: AllocationEndpoint; room: number }[], ctx: CurrencyContext): Promise<string[]> {
  const d = new Draft();
  const ids = takeFrom(amount, places).map((p) => movePlan(d, { month, from: { kind: 'savings', accountId: walletId }, to: p.place, amount: p.amount }, 'reallocate_leftover', ctx));
  await d.save();
  return ids;
}

/** A line with no day of its own yet, planned in `month`. */
export async function moveItemToMonth(_uid: string, _basketId: string, itemId: string, month: string): Promise<void> {
  const d = new Draft();
  setPlan(d, itemId, month, {}, 'month');
  await d.save();
}

export async function skipMonth(_uid: string, _basketId: string, itemIds: string[], month: string): Promise<void> {
  const d = new Draft();
  for (const id of itemIds) skip(d, id, month);
  await d.save();
}

export async function unskipMonth(_uid: string, _basketId: string, itemIds: string[], month: string): Promise<void> {
  const d = new Draft();
  for (const id of itemIds) unskip(d, id, month);
  await d.save();
}

/** A skipped line back in `month`: with its usual plan, or with `amount` for that month only. Undo skips it again. */
export async function bringBack(_uid: string, _basketId: string, item: BasketItemSource, month: string, amount: number | null, _basket: CadenceBasket | null): Promise<Undo> {
  const d = new Draft();
  unskip(d, item.id, month);
  if (amount !== null) setPlan(d, item.id, month, { amount }, 'month');
  return d.save();
}

/** One line's amount, this month only or from this month on. `amount` is for the whole month. */
export async function changeMonthAmount(
  _uid: string,
  item: { bucketId: string; itemId: string; month: string; due: Date | null; recurring: boolean; occurrences: number; planned: number; currency: string },
  amount: number,
  scope: EditScope,
  ctx: CurrencyContext,
): Promise<void> {
  const own = (n: number) => round2(convert(n, ctx.display, item.currency || ctx.base, ctx.rates));
  const d = new Draft();
  // From now on, the plan is per time it happens; one month's own amount is the month's total.
  setPlan(d, item.itemId, item.month, { amount: own(scope === 'future' && item.occurrences > 1 ? amount / item.occurrences : amount) }, scope);
  await d.save();
}

export interface WhyInput {
  later: boolean;
  avoidability: OverspendAvoidability;
  note: string;
}

/** "Why did it happen?": explains an overspend. It says nothing about where
 *  the money came from, so what was not covered stays uncovered. */
export async function explainOverspend(_uid: string, item: { bucketId: string; itemId: string; month: string; over: number; toCover: number }, why: WhyInput, savedId: string | null, ctx: CurrencyContext): Promise<void> {
  const d = new Draft();
  const answers = { awareness: why.later ? 'discovered_later' : 'conscious', noticedOn: why.later ? dayFromDate(new Date()) : null, avoidability: why.avoidability, otherSources: item.toCover > 0 ? [{ source: 'not_covered', amount: home(item.toCover, ctx) }] : [], uncovered: home(item.toCover, ctx), followsUp: [] };
  const before = savedId ? d.book.changes.filter((c) => c.kind === 'overspend_explained' && (c.groupId ?? c.id) === savedId) : [];
  if (before.length) for (const c of before) d.setChange({ ...c, answers: { ...(c.answers ?? {}), ...answers }, note: why.note || null, reason: 'other' });
  else d.setChange({ kind: 'overspend_explained', itemId: item.itemId, from: item.month, amount: home(item.over, ctx), reason: 'other', note: why.note || null, answers });
  await d.save();
}

export async function closeBasketMonth(_uid: string, basketId: string, month: string, note: string): Promise<void> {
  const d = new Draft();
  d.setChange({ kind: 'closed', basketId, from: month, note: note.trim() || null });
  await d.save();
}

export async function reopenBasketMonth(_uid: string, basketId: string, month: string): Promise<void> {
  const d = new Draft();
  d.clearState(basketId, month, ['closed']);
  await d.save();
}

/** A one-time expense, in the One-time basket (made the first time it is needed). */
export async function addOneTime(_uid: string, basket: { id: string; kind?: 'Fixed' | 'Variable' } | null, item: CreateBucketLineItemInput, month: string, ctx: CurrencyContext): Promise<void> {
  // Once, whatever the basket's own rhythm: next month starts with an empty one.
  const once: CreateBucketLineItemInput = { ...item, recurrence: { frequency: 'Once', interval: 1 } };
  const d = new Draft();
  if (basket) addLine(d, basket.id, once as LineInput);
  else makeBasketIn(d, { name: 'One-time', description: 'Extras for one month', deadline: null, currency: ctx.display, kind: 'Fixed', type: 'Expense', cadence: 'Monthly', repeats: 'monthly', startMonth: month }, [once]);
  await d.save();
}

export interface RecordMoveInput {
  fromId: string;
  toId: string;
  amount: number;
  charge: number;
  date: Date;
  month: string;
  savings: boolean;
  /** The lines it pays, so the move counts against them. */
  items: { bucketId: string; itemId: string; left: number }[];
}

/** A real transfer. Split over the lines it pays, with the charge on the first part. The parts are one group. */
async function recordWalletMoveWrite(_uid: string, m: RecordMoveInput): Promise<void> {
  const d = new Draft();
  const linked = takeFrom(
    m.amount,
    // A transfer can only be for money kept or moved. What a bill needs is paid by its own entry.
    m.items.filter((i) => d.hasItem(i.itemId) && ['hold', 'move'].includes(d.itemOf(i.itemId).direction)).map((i) => ({ place: i, room: i.left })),
  ).map((p) => ({ item: p.place as (typeof m.items)[number] | null, amount: p.amount }));
  const rest = round2(m.amount - linked.reduce((s, p) => s + p.amount, 0));
  const last = linked[linked.length - 1];
  if (rest > 0 && last) last.amount = round2(last.amount + rest);
  else if (rest > 0) linked.push({ item: null, amount: rest });
  const groupId = linked.length > 1 ? crypto.randomUUID() : null;
  const at = when(m.date);
  for (const [n, p] of linked.entries()) {
    const cur = inCurrency(d, { walletId: m.fromId, itemId: null, amount: p.amount, day: at.day });
    d.addEntry({ type: 'transfer', ...at, month: m.month, amount: p.amount, toAmount: receivedIn(d, m.fromId, m.toId, p.amount, at.day), fee: n === 0 ? m.charge : 0, fromWalletId: m.fromId, toWalletId: m.toId, forItemId: p.item?.itemId ?? null, groupId, rateToBase: cur.rateToBase, rateSource: cur.rateSource });
  }
  await d.save();
}

/** What arrives in a wallet of another currency, at the day's rate. null when both are the same. */
export function receivedIn(d: Draft, fromId: string, toId: string, amount: number, day: string): number | null {
  const [a, b] = [d.currencyOf(fromId), d.currencyOf(toId)];
  if (a === b) return null;
  const rate = (c: string) => (c === d.book.ledger.homeCurrency ? 1 : (d.book.rateOn?.(c, day) ?? null));
  const [x, y] = [rate(a), rate(b)];
  return x == null || y == null ? null : (amount * x) / y;
}

/** Guarded: the parts have fresh ids, so a double tap would otherwise move the money twice. */
export const recordWalletMove = guardWrite('recordWalletMove', recordWalletMoveWrite);

const settledIn = (month: string) => openLedger().book.months.find((m) => m.id === month)?.settled ?? [];

export async function settleMove(_uid: string, m: { fromId: string; toId: string; month: string; amount: number; how: MoveResolutionHow }): Promise<string> {
  const id = crypto.randomUUID();
  await openLedger().store.saveMonth(m.month, { settled: [...settledIn(m.month), { id, fromId: m.fromId, toId: m.toId, amount: m.amount, how: m.how }] });
  return id;
}

export async function unsettleMove(_uid: string, ids: string[]): Promise<void> {
  const { book, store } = openLedger();
  for (const m of book.months) if (m.settled?.some((x) => ids.includes(x.id))) await store.saveMonth(m.id, { settled: m.settled.filter((x) => !ids.includes(x.id)) });
}

/** Lines moved to `day` of `month`, for that month or from it on. */
export async function moveItemDates(_uid: string, _basketId: string, items: BasketItemSource[], month: string, day: number, scope: MoveScope, _basket: CadenceBasket | null): Promise<void> {
  const d = new Draft();
  for (const item of items) moveDay(d, item.id, month, day, scope);
  await d.save();
}
