// Changing a line's plan: one month, or from a month on. The past keeps what
// it had, because amounts, days and what pays for it all say when they start.

import { ALWAYS, byMonth, choosePeriods, dayIn, duesOf, inForce, lastDay, monthOf, scheduleOf, addMonths, type Behaviour, type Day, type Item, type Month, type PaidBy, type Repeat } from '@/src/core/ledger';
import { everyOf } from '@/src/core/ledger/move/schedule';
import { bookOf } from '@/src/core/ledger';
import { Refused } from '@/src/core/ledger/store';
import type { Frequency, ItemKind, IncomeMode } from '@/src/core/shared/firestore/types';
import { dayFromDate, sourceLine, todayHere, type Draft } from './ledgerDraft';

export type PlanScope = 'month' | 'future';
export type Shares = { lineId: string; amount: number | null }[];

const firstOf = (m: Month): Day => `${m}-01`;
/** A dated list with one more start. One that starts the same day is replaced; later ones stay. */
export const startingOn = <T extends { from: Day }>(list: T[], next: T): T[] => [...list.filter((x) => x.from !== next.from), next].sort((a, b) => (a.from < b.from ? -1 : 1));

export const repeatOf = (d: Draft, i: Item): Repeat[] => scheduleOf(i, d.basketOf(i.basketId));
export const repeats = (d: Draft, i: Item) => repeatOf(d, i).length > 0;

/** The due days of a line in a month, with what this action has already changed. */
function duesIn(d: Draft, i: Item, month: Month) {
  const book = bookOf({ ...d.book, baskets: [...d.book.baskets.filter((b) => b.id !== i.basketId), d.basketOf(i.basketId)], items: [...d.book.items.filter((x) => x.id !== i.id), i] });
  return duesOf(book, i, lastDay(month)).dues.filter((x) => (x.period ? x.period.slice(0, 7) : x.due ? monthOf(x.due) : null) === month);
}

/** The periods of a line in a month: the month itself, or each of its days. */
function periodsIn(d: Draft, i: Item, month: Month): string[] {
  const r = repeatOf(d, i);
  if (!r.length || byMonth(r.at(-1)!.every)) return [month];
  const days = duesIn(d, i, month).map((x) => x.period!);
  return days.length ? days : [month];
}

/** The line no longer ends before `month`. */
function openUntil(d: Draft, i: Item, month: Month): Item {
  const r = repeatOf(d, i);
  const last = r.at(-1);
  if (!last?.until || last.until >= firstOf(month)) return i;
  return d.setItem(i.id, { repeat: [...r.slice(0, -1), { ...last, until: null }], visibility: 'visible' });
}

/** What a line is for a month, or from it on. `amount` is for each time it falls due; for one month, for the whole of it. */
export function setPlan(d: Draft, itemId: string, month: Month, plan: { amount?: number; day?: number | null }, scope: PlanScope): void {
  let i = d.itemOf(itemId);
  if (!repeats(d, i)) {
    // A one-off takes it, and moves to this month.
    const day = plan.day ?? (i.dueDate ? Number(i.dueDate.slice(8)) : 1);
    d.setItem(itemId, { ...(plan.amount === undefined ? {} : { amounts: [{ from: ALWAYS, amount: plan.amount }] }), dueDate: dayIn(month, day) });
    d.clearState(itemId, month, ['skipped', 'closed']);
    return;
  }
  i = openUntil(d, i, month);
  const r = repeatOf(d, i);
  if (scope === 'month') {
    const periods = periodsIn(d, i, month);
    const none = !duesIn(d, i, month).length;
    const day = plan.day ?? (none ? (r.at(-1)!.days[0] ?? 1) : null);
    for (const p of periods) {
      d.clearState(itemId, p, ['skipped', 'closed']);
      d.setChange({ kind: 'changed', itemId, from: p, ...(plan.amount === undefined ? {} : { amount: plan.amount / periods.length }), ...(day ? { due: dayIn(month, day) } : {}) });
    }
    return;
  }
  const patch: Partial<Item> = {};
  if (plan.amount !== undefined) {
    patch.amounts = startingOn(i.amounts.length ? i.amounts : [{ from: ALWAYS, amount: plan.amount }], { from: firstOf(month), amount: plan.amount });
    for (const p of periodsIn(d, i, month)) {
      const c = d.changeOf(`${itemId}__plan__${p}`);
      if (c?.status === 'active') d.setChange({ kind: 'changed', itemId, from: p, amount: null });
    }
  }
  if (plan.day) patch.repeat = movedTo(r, month, plan.day);
  // It starts sooner than it did.
  if (!patch.repeat && monthOf(r[0].from) > month) patch.repeat = [{ ...r[0], from: dayIn(month, r[0].days[0] ?? 1) }, ...r.slice(1)];
  d.setItem(itemId, patch);
  d.clearState(itemId, month, ['skipped', 'closed']);
}

function movedTo(r: Repeat[], month: Month, day: number): Repeat[] {
  const now = inForce(r, lastDay(month)) ?? r[0];
  if (!byMonth(now.every) || now.every === 'twice_a_month') throw new Refused('Only a line due once a month or less can move to another day. Change how often it repeats instead.');
  if (firstOf(month) <= r[0].from) return [{ ...r[0], from: dayIn(month, day), days: [day] }, ...r.slice(1)];
  return startingOn(r, { ...now, from: firstOf(month), days: [day] });
}

export function moveDay(d: Draft, itemId: string, month: Month, day: number, scope: PlanScope): void {
  const i = d.itemOf(itemId);
  if (!repeats(d, i)) return void d.setItem(itemId, { dueDate: dayIn(month, day) });
  if (scope === 'month') return void d.setChange({ kind: 'changed', itemId, from: month, due: dayIn(month, day) });
  d.setItem(itemId, { repeat: movedTo(repeatOf(d, i), month, day) });
  // Later months that had a day of their own follow.
  for (const c of d.book.changesOf.get(itemId) ?? []) if (c.kind === 'changed' && c.due && c.from >= month) d.setChange({ kind: 'changed', itemId, from: c.from, due: null });
}

export function skip(d: Draft, itemId: string, month: Month): void {
  for (const p of periodsIn(d, d.itemOf(itemId), month)) d.setChange({ kind: 'skipped', itemId, from: p });
}
export function unskip(d: Draft, itemId: string, month: Month): void {
  const r = repeatOf(d, d.itemOf(itemId));
  if (!r.length || byMonth(r.at(-1)!.every)) return d.clearState(itemId, month, ['skipped']);
  for (const c of d.book.changesOf.get(itemId) ?? []) if (c.kind === 'skipped' && c.from.slice(0, 7) === month) d.undoChange(c.id);
}

/** What pays for a line: this month only, or from it on. */
export function setSources(d: Draft, itemId: string, month: Month, shares: Shares, scope: PlanScope): void {
  const i = d.itemOf(itemId);
  const by = shares.map((s): PaidBy | null => {
    const line = sourceLine(d, s.lineId);
    return line ? { itemId: line, amount: s.amount } : null;
  }).filter((x): x is PaidBy => x != null);
  if (!repeats(d, i)) return void d.setItem(itemId, { paidBy: [{ from: ALWAYS, by }] });
  if (scope === 'month') {
    for (const p of periodsIn(d, i, month)) d.setChange({ kind: 'changed', itemId, from: p, paidBy: by });
    return;
  }
  d.setItem(itemId, { paidBy: startingOn(i.paidBy.length ? i.paidBy : [{ from: ALWAYS, by: [] }], { from: firstOf(month), by }) });
  for (const p of periodsIn(d, i, month)) if (d.changeOf(`${itemId}__plan__${p}`)?.paidBy) d.setChange({ kind: 'changed', itemId, from: p, paidBy: null });
}

/** The last month a line applies. null: no end. */
export function setUntil(d: Draft, itemId: string, month: Month | null): void {
  const i = d.itemOf(itemId);
  const r = repeatOf(d, i);
  if (!r.length) return;
  const end = month ? lastDay(month) : null;
  d.setItem(itemId, { repeat: r.filter((x, n) => n === 0 || !end || x.from <= end).map((x) => ({ ...x, until: end })) });
}

// ---- a line, as the forms give it

export interface LineInput {
  name: string;
  description: string;
  amount: number;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  necessity: 'MustHave' | 'NiceToHave';
  categoryId: string;
  accountId: string | null;
  toAccountId?: string | null;
  charges?: number | null;
  dueDate: Date | null;
  recurrence?: { frequency: Frequency; interval: number; rule?: string | null } | null;
  automation?: { mode: 'off' | 'remind' | 'prepare' } | null;
  neededBy?: Date | null;
  itemKind?: ItemKind | null;
  incomeMode?: IncomeMode | null;
  confidence?: 'Confirmed' | 'Expected' | null;
  fundedByGoalId?: string | null;
  currency?: string | null;
  subItems?: { id: string; name: string; amount: number; completed: boolean }[];
  activeFrom?: string | null;
  funding?: Shares | null;
  /** How it is spent, when the form asked. */
  behaviour?: Behaviour;
  spendDays?: Item['spendDays'];
}

/** How often it repeats. null: one time. */
function scheduleOfInput(d: Draft, basketId: string, input: LineInput): { repeat: Repeat[]; dueDate: Day | null } {
  const b = d.basketOf(basketId);
  const start = input.activeFrom ? firstOf(input.activeFrom) : (b.startsOn ?? firstOf(monthOf(todayHere())));
  const anchor = input.dueDate ? dayFromDate(input.dueDate) : start;
  const own = input.recurrence;
  if (own ? own.frequency === 'Once' && !own.rule : !b.repeat.length) return { repeat: [], dueDate: input.dueDate ? anchor : null };
  const base = b.repeat.at(-1);
  const how = own ? everyOf(own.frequency, own.interval, own.rule, anchor) : base ? { every: base.every, days: byMonth(base.every) ? (base.every === 'twice_a_month' ? base.days : [Number(anchor.slice(8))]) : base.days } : null;
  if (!how) throw new Refused('Dredda cannot repeat it that way. Choose every day, weekday, week, two weeks, twice a month, month, quarter or year.');
  return { repeat: [{ from: input.activeFrom && anchor < start ? start : anchor, every: how.every, days: how.days, until: null }], dueDate: null };
}

const KIND: Record<ItemKind, Behaviour> = { payment: 'at_once', allowance: 'bit_by_bit', set_aside: 'at_once' };
const behaviourOf = (input: LineInput): Behaviour | null => input.behaviour ?? (input.incomeMode ? (input.incomeMode === 'trickle' ? 'bit_by_bit' : 'at_once') : input.itemKind ? KIND[input.itemKind] : null);

const DIRECTION = { spending: 'out', income: 'in', savings: 'hold', transfer: 'move', investment: 'out', debt: 'out' } as const;

function fieldsOf(d: Draft, basketId: string, input: LineInput): Partial<Item> {
  const b = d.basketOf(basketId);
  const direction = DIRECTION[b.type];
  const wallet = (id: string | null | undefined) => (id && d.book.wallet.has(id) ? id : null);
  return {
    name: input.name.trim(),
    description: input.description.trim() || null,
    categoryId: input.categoryId && d.ledger.categories.some((c) => c.id === input.categoryId) ? input.categoryId : null,
    fromWalletId: direction === 'in' ? null : wallet(input.accountId),
    toWalletId: direction === 'in' ? wallet(input.accountId) : wallet(input.toAccountId),
    priority: input.priority,
    necessity: input.necessity === 'MustHave' ? 'must' : 'nice',
    ...(input.charges === undefined ? {} : { fee: input.charges }),
    ...(input.automation === undefined ? {} : { remind: Boolean(input.automation && input.automation.mode !== 'off') }),
    ...(input.neededBy === undefined ? {} : { neededBy: input.neededBy ? dayFromDate(input.neededBy) : null }),
    ...(input.confidence === undefined ? {} : { certainty: input.confidence ? { is: input.confidence === 'Confirmed' ? ('confirmed' as const) : ('expected' as const), percent: null } : null }),
    ...(input.currency === undefined ? {} : { currency: input.currency && input.currency !== b.currency ? input.currency : null }),
    ...(input.subItems === undefined ? {} : { checklist: input.subItems.map((x) => ({ id: x.id, name: x.name, done: x.completed, ...(x.amount ? { amount: x.amount } : {}) })) }),
    ...(input.spendDays === undefined ? {} : { spendDays: input.spendDays }),
  };
}

export function addLine(d: Draft, basketId: string, input: LineInput, id = crypto.randomUUID()): string {
  const b = d.basketOf(basketId);
  const order = Math.max(0, ...d.itemsIn(basketId).map((i) => i.order)) + 1;
  const shares = input.funding?.length ? input.funding : b.defaults.sourceItemId && DIRECTION[b.type] !== 'in' ? [{ lineId: b.defaults.sourceItemId, amount: null }] : [];
  const goal = input.fundedByGoalId ? d.itemsIn(input.fundedByGoalId).find((i) => i.direction === 'hold') : null;
  d.addItem({
    id,
    basketId,
    ...fieldsOf(d, basketId, input),
    name: input.name.trim(),
    direction: DIRECTION[b.type],
    order,
    behaviour: [{ from: ALWAYS, is: behaviourOf(input) ?? 'at_once' }],
    amounts: [{ from: ALWAYS, amount: input.amount }],
    ...scheduleOfInput(d, basketId, input),
    ...(b.type === 'income' ? { incomeKind: 'other' as const } : {}),
  });
  if (goal) d.setItem(id, { paidBy: [{ from: ALWAYS, by: [{ itemId: goal.id, amount: null }] }] });
  else if (shares.length) setSources(d, id, monthOf(todayHere()), shares, 'future');
  if (shares.length) d.setItem(id, { paidBy: [{ from: ALWAYS, by: d.itemOf(id).paidBy.at(-1)!.by }] });
  return id;
}

/** An edited line. What it was before this month stays as it was. */
export function editLine(d: Draft, itemId: string, input: LineInput): void {
  const i = d.itemOf(itemId);
  const month = monthOf(todayHere());
  const r = repeatOf(d, i);
  const patch: Partial<Item> = fieldsOf(d, i.basketId, input);
  // Started this month, or never used: it simply changes.
  const fresh = !r.length || monthOf(r[0].from) >= month || !(d.book.entriesFor.get(itemId)?.length || d.book.entriesFrom.get(itemId)?.length);
  const now = inForce(i.amounts, todayHere())?.amount ?? i.amounts[0]?.amount ?? 0;
  if (Math.abs(now - input.amount) > 0.004) patch.amounts = fresh ? [{ from: ALWAYS, amount: input.amount }] : startingOn(i.amounts, { from: firstOf(month), amount: input.amount });
  const is = behaviourOf(input);
  if (is && is !== i.behaviour.at(-1)?.is) patch.behaviour = fresh ? [{ from: ALWAYS, is }] : startingOn(i.behaviour, { from: firstOf(month), is });
  const next = scheduleOfInput(d, i.basketId, input);
  const [a, b] = [r.at(-1), next.repeat[0]];
  const same = a && b ? a.every === b.every && a.days.join() === b.days.join() && (byMonth(a.every) || a.from === b.from || !fresh) : !a && !b && i.dueDate === next.dueDate;
  if (!same) {
    if (fresh || !a || !b) Object.assign(patch, next);
    else patch.repeat = startingOn(r, { ...b, from: byMonth(b.every) ? firstOf(month) : b.from < todayHere() ? nextOn(b, todayHere()) : b.from, until: a.until });
  }
  d.setItem(itemId, patch);
  if (input.fundedByGoalId) {
    const goal = d.itemsIn(input.fundedByGoalId).find((x) => x.direction === 'hold');
    if (goal) d.setItem(itemId, { paidBy: startingOn(i.paidBy, { from: fresh ? ALWAYS : firstOf(month), by: [{ itemId: goal.id, amount: null }] }) });
  } else if (input.funding) setSources(d, itemId, month, input.funding, 'future');
}

/** The first day on or after `day` that keeps the same rhythm. */
function nextOn(r: Repeat, day: Day): Day {
  const gap = r.every === 'week' ? 7 : r.every === 'two_weeks' ? 14 : 1;
  const days = Math.round((Date.parse(day) - Date.parse(r.from)) / 86_400_000);
  return new Date(Date.parse(r.from) + Math.ceil(days / gap) * gap * 86_400_000).toISOString().slice(0, 10);
}

/** How a line is spent, from this month on (issue 34). */
export function setBehaviour(d: Draft, itemId: string, is: Behaviour, spendDays: Item['spendDays'] = null): void {
  const i = d.itemOf(itemId);
  d.setItem(itemId, { behaviour: startingOn(i.behaviour, { from: firstOf(monthOf(todayHere())), is }), spendDays: is === 'bit_by_bit' ? spendDays : null });
}

export { addMonths, choosePeriods, firstOf };
