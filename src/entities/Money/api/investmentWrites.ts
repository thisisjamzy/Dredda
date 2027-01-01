'use client';

// Investments. Each one is a basket: a line for what goes in, and a line for
// what should come back, with the days it is due. Money is always entries,
// so what it made is never stored.

import { ALWAYS, byMonth, monthOf, type Every } from '@/src/core/ledger';
import { Refused } from '@/src/core/ledger/store';
import { convert, type CurrencyContext } from '@/src/core/shared/firestore/currency';
import { guardWrite } from '@/src/core/shared/firestore/writeGuard';
import type { InvestmentPart } from '@/src/core/shared/firestore/types';
import { firstPutIn, type CloseInvestmentWay, type InvestmentPlan, type InvestmentSource } from '../model/investments';
import type { PaymentPeriod, PutPlan } from '../model/investmentDays';
import { dayFromDate, Draft, inCurrency, repeatFrom, sideLine, todayHere, when, type Day, type Undo } from './ledgerDraft';

/** Returns are income in their own category; what goes in is money out in another. Made the first time. */
export const RETURNS_CATEGORY_ID = 'investment-returns';
const PUT_IN_CATEGORY_ID = 'investments';

function categoryFor(d: Draft, out: boolean): string {
  const id = out ? PUT_IN_CATEGORY_ID : RETURNS_CATEGORY_ID;
  if (!d.ledger.categories.some((c) => c.id === id)) d.addCategory({ id, name: out ? 'Investments' : 'Investment returns', type: out ? 'Expense' : 'Income' });
  return id;
}

export interface InvestmentMove {
  amount: number;
  date: Date;
  walletId: string;
  note: string;
}

const WORDS: Record<InvestmentPart, string> = { put_in: 'Put into', reinvested: 'Reinvested in', return: 'Return from', closing: 'Came back from' };

/** The line money goes in on: the one it is planned as, or its own. */
const putLine = (d: Draft, id: string) => d.itemsIn(id).filter((i) => i.direction === 'out').sort((a, b) => Number(a.id.endsWith(':out')) - Number(b.id.endsWith(':out')))[0]?.id ?? sideLine(d, id, 'out');

function addMoney(d: Draft, investment: { id: string; name: string }, part: InvestmentPart, m: InvestmentMove & { due?: string | null; occurredAt?: Date; covers?: string[]; charge?: number }): string {
  const out = part === 'put_in' || part === 'reinvested';
  const line = out ? putLine(d, investment.id) : sideLine(d, investment.id, 'in');
  const at = when(m.date, m.occurredAt);
  const periods = [...new Set([...(m.covers ?? []), ...(m.due ? [m.due] : [])])].sort();
  return d.addEntry({
    type: out ? 'out' : 'in',
    ...at,
    amount: m.amount,
    fee: out ? (m.charge ?? 0) : 0,
    [out ? 'fromWalletId' : 'toWalletId']: m.walletId,
    [out ? 'forItemId' : 'sourceItemId']: line,
    [out ? 'forPeriods' : 'sourcePeriods']: periods,
    // Its own returns going back in.
    ...(part === 'reinvested' ? { sourceItemId: sideLine(d, investment.id, 'in'), sourceHow: 'chosen' as const } : {}),
    categoryId: (out && d.itemOf(line).categoryId) || categoryFor(d, out),
    description: m.note.trim() || `${WORDS[part]} ${investment.name}`,
    ...inCurrency(d, { walletId: m.walletId, itemId: line, amount: m.amount, day: at.day }),
  }).id;
}

export interface InvestmentDraft {
  name: string;
  runBy: string;
  notes: string;
  amount: number;
  startDate: Date;
  walletId: string | null;
  endDate: Date | null;
  capitalBackOn: Date | null;
  /** It was running before it was added: no wallet moves, and this much had already come back. */
  already: { returned: number } | null;
  plan: InvestmentPlan | null;
  /** Past days said to be missed, and the ones settled without an entry. New investments only. */
  missed?: string[];
  settled?: SettledReturn[];
}

/** A past return already in the wallets' balances, or (0) covered by a bigger one. */
export type SettledReturn = { due: string; amount: number };

const dayOrNull = (x: Date | null) => (x ? dayFromDate(x) : null);

/** What it should bring back, and when. A percentage is worked out from what was put in, and kept as an amount. */
function setReturns(d: Draft, id: string, plan: InvestmentPlan | null, putIn: number, ends: (Day | null)[]): void {
  const line = sideLine(d, id, 'in');
  const i = d.itemOf(line);
  if (!plan) return void d.setItem(line, { repeat: [], amounts: i.amounts });
  const amount = plan.mode === 'fixed' ? plan.value : Math.round(putIn * plan.value) / 100;
  const first = dayFromDate(plan.first);
  const from = dayFromDate(plan.from);
  const until = ends.filter((x): x is Day => Boolean(x)).sort()[0] ?? null;
  const every: Every = plan.every;
  const r = { ...repeatFrom(first, every, until), from: from > first ? from : first };
  const was = i.repeat?.at(-1);
  const now = i.amounts.at(-1)?.amount;
  const recorded = (d.book.entriesFrom.get(line) ?? []).some((e) => e.sourcePeriods.length);
  // What it paid before today stays as it was planned then.
  const today = todayHere();
  const changed = !was || was.every !== r.every || was.days.join() !== r.days.join() || (now ?? amount) !== amount;
  if (recorded && was && changed && r.from <= today) {
    const start = byMonth(every) ? `${monthOf(today)}-01` : today;
    d.setItem(line, { repeat: [...i.repeat!.filter((x) => x.from < start).map((x) => ({ ...x, until: null })), { ...r, from: start }], amounts: [...i.amounts.filter((a) => a.from < start), { from: start, amount }], toWalletId: plan.walletId });
  } else d.setItem(line, { repeat: [r], amounts: [{ from: ALWAYS, amount }], toWalletId: plan.walletId });
}

const settle = (d: Draft, id: string, list: SettledReturn[]) => {
  const line = sideLine(d, id, 'in');
  for (const s of list) {
    if (!(s.amount > 0)) continue;
    const key = `had:${id}:${s.due}`;
    if (d.book.entries.some((e) => e.id === key)) d.setEntry(key, { status: 'active', amount: s.amount });
    else d.addEntry({ id: key, type: 'off_book', day: s.due, amount: s.amount, sourceItemId: line, sourcePeriods: [s.due], reason: 'before_dredda', description: 'Already in your wallets' });
  }
};
const miss = (d: Draft, id: string, days: string[]) => {
  for (const due of days) d.setChange({ kind: 'missed', itemId: sideLine(d, id, 'in'), from: due });
};

/** A new investment in what the action saves. `inside`: the basket it sits in. */
export function makeInvestment(d: Draft, v: InvestmentDraft, currency: string, inside: string | null = null): string {
  const id = crypto.randomUUID();
  if (!v.already && !v.walletId && v.amount > 0) throw new Refused('Choose the wallet it is paid from.');
  d.addBasket({ id, type: 'investment', name: v.name.trim(), currency, insideId: inside, startsOn: dayFromDate(v.startDate), endsOn: dayOrNull(v.endDate), notes: v.notes.trim() || null, investment: { runBy: v.runBy.trim() || null, capitalBackOn: dayOrNull(v.capitalBackOn), closed: null } });
  sideLine(d, id, 'in');
  sideLine(d, id, 'out');
  setReturns(d, id, v.plan, v.amount, [dayOrNull(v.endDate), dayOrNull(v.capitalBackOn)]);
  if (v.already) before(d, id, dayFromDate(v.startDate), v.amount, v.already.returned);
  else if (v.amount > 0) addMoney(d, { id, name: v.name.trim() }, 'put_in', { amount: v.amount, date: v.startDate, walletId: v.walletId!, note: '' });
  settle(d, id, v.settled ?? []);
  miss(d, id, v.missed ?? []);
  return id;
}

/** What went in and came back before Dredda. No wallet moves. */
function before(d: Draft, id: string, day: Day, putIn: number, returned: number): void {
  const set = (key: string, amount: number, link: object, words: string) => {
    const had = d.book.entries.find((e) => e.id === key);
    if (amount > 0 && had) d.setEntry(key, { status: 'active', amount, day, month: monthOf(day) });
    else if (amount > 0) d.addEntry({ id: key, type: 'off_book', day, amount, ...link, reason: 'before_dredda', description: words });
    else if (had?.status === 'active') d.setEntry(key, { status: 'deleted' });
  };
  set(`start:${id}`, putIn, { forItemId: sideLine(d, id, 'out') }, 'Put in before Dredda');
  set(`had:${id}`, returned, { sourceItemId: sideLine(d, id, 'in') }, 'Returns before Dredda');
}

async function addInvestmentWrite(_uid: string, v: InvestmentDraft, ctx: CurrencyContext): Promise<string> {
  const d = new Draft();
  const id = makeInvestment(d, v, ctx.base);
  await d.save();
  return id;
}
export const addInvestment = guardWrite('addInvestment', addInvestmentWrite);

/** Saves an edited investment. Its first money in follows when the amount, day or wallet changed. */
export async function editInvestment(_uid: string, was: InvestmentSource, v: InvestmentDraft, _ctx?: CurrencyContext): Promise<void> {
  const d = new Draft();
  const b = d.basketOf(was.id);
  d.setBasket(was.id, { name: v.name.trim(), notes: v.notes.trim() || null, startsOn: dayFromDate(v.startDate), endsOn: dayOrNull(v.endDate), investment: { ...b.investment!, runBy: v.runBy.trim() || null, capitalBackOn: dayOrNull(v.capitalBackOn) } });
  const first = was.opening ? null : firstPutIn(was);
  if (v.already) before(d, was.id, dayFromDate(v.startDate), v.amount, v.already.returned);
  else if (first && v.walletId && d.book.entries.some((e) => e.id === first.id)) {
    const day = dayFromDate(v.startDate);
    const note = first.note === `Put into ${was.name}` ? `Put into ${v.name.trim()}` : first.note;
    d.setEntry(first.id, { amount: v.amount, fromWalletId: v.walletId, day, month: monthOf(day), description: note });
  } else if (!first && !was.entries.some((e) => e.part === 'put_in' || e.part === 'reinvested') && v.amount > 0.004) {
    // Nothing was put in yet: the amount typed now is the money put in. With no wallet it went in before Dredda.
    if (v.walletId) addMoney(d, { id: was.id, name: v.name.trim() }, 'put_in', { amount: v.amount, date: v.startDate, walletId: v.walletId, note: '' });
    else before(d, was.id, dayFromDate(v.startDate), v.amount, 0);
  }
  const putIn = was.entries.filter((e) => e.part === 'put_in' || e.part === 'reinvested').reduce((n, e) => n + e.amount, 0) || v.amount;
  setReturns(d, was.id, v.plan, putIn, [dayOrNull(v.endDate), dayOrNull(v.capitalBackOn)]);
  await d.save();
}

/** Money that came back, against the day it was expected (or none, for an extra one). */
export async function recordReturn(_uid: string, investment: { id: string; name: string }, m: InvestmentMove & { due: string | null; occurredAt?: Date; timeSource?: 'user' | 'recorded' }, _ctx?: CurrencyContext): Promise<Undo> {
  const d = new Draft();
  addMoney(d, investment, 'return', m);
  return d.save();
}

export interface PastReturn {
  due: string;
  amount: number;
  date: Date;
  walletId: string;
}

/** One return, in what the action saves. */
export const returnIn = (d: Draft, investment: { id: string; name: string }, r: PastReturn): string => addMoney(d, investment, 'return', { ...r, note: '' });

/** Past returns that came in and were never recorded, each as its own entry on its own day. */
export async function recordPastReturns(_uid: string, investment: { id: string; name: string }, list: PastReturn[], _ctx?: CurrencyContext): Promise<Undo> {
  const d = new Draft();
  for (const r of list) addMoney(d, investment, 'return', { ...r, note: '' });
  return d.save();
}

/** Sorts out an investment's late returns in one go: the ones that came in, and the ones that never will. */
export async function catchUpReturns(_uid: string, investment: { id: string; name: string }, past: { add: PastReturn[]; settled: SettledReturn[]; missed: string[] }, _ctx?: CurrencyContext): Promise<Undo> {
  const d = new Draft();
  const by = (due: string) => [...past.add].filter((r) => r.due > due).sort((a, b) => (a.due < b.due ? -1 : 1))[0];
  // A day covered by a bigger return is a day that return answers.
  const covered = new Map<string, string[]>();
  for (const s of past.settled) if (!(s.amount > 0) && by(s.due)) covered.set(by(s.due).due, [...(covered.get(by(s.due).due) ?? []), s.due]);
  for (const r of past.add) addMoney(d, investment, 'return', { ...r, note: '', covers: covered.get(r.due) });
  settle(d, investment.id, past.settled);
  miss(d, investment.id, past.missed);
  return d.save();
}

/** A past return settled without an entry is expected again. */
export async function unsettleReturn(_uid: string, id: string, due: string): Promise<void> {
  const d = new Draft();
  const line = sideLine(d, id, 'in');
  for (const e of d.book.entriesFrom.get(line) ?? []) if (e.type === 'off_book' && e.sourcePeriods.includes(due)) d.setEntry(e.id, e.sourcePeriods.length > 1 ? { sourcePeriods: e.sourcePeriods.filter((p) => p !== due) } : { status: 'deleted' });
  await d.save();
}

/** More money in: fresh from a wallet, or its own returns going back in.
 *  `covers`: the due days one payment pays for (Payments over time). */
export async function putMoreIn(_uid: string, investment: { id: string; name: string; basketItem?: { bucketId: string; itemId: string } | null }, part: 'put_in' | 'reinvested', m: InvestmentMove, _ctx?: CurrencyContext, covers?: string[]): Promise<Undo> {
  const d = new Draft();
  addMoney(d, investment, part, { ...m, covers });
  return d.save();
}

// ---- Payments over time (design: Investments, section 6) ----

function setPeriods(d: Draft, id: string, periods: PaymentPeriod[]): void {
  const lines = { return: sideLine(d, id, 'in'), put: putLine(d, id) };
  const keep = new Set(periods.map((p) => p.id));
  for (const line of Object.values(lines)) for (const c of d.book.changesOf.get(line) ?? []) if ((c.kind === 'missed' || c.kind === 'before_dredda') && (c.from !== c.to || line === lines.put || c.kind === 'before_dredda') && !keep.has(c.id)) d.undoChange(c.id);
  for (const p of periods) if (!d.changeOf(p.id)) d.setChange({ kind: p.kind, itemId: lines[p.side], from: p.from, to: p.to, note: p.note || null });
}

/** The schedule money goes in on, and every stretch marked, saved together. Null stops the schedule. */
export async function saveSchedule(_uid: string, id: string, plan: PutPlan | null, periods: PaymentPeriod[], ctx: CurrencyContext, currency: string): Promise<void> {
  // Amounts are typed in the currency shown; the record keeps its own.
  const back = (n: number) => (currency === ctx.display ? n : convert(n, ctx.display, currency, ctx.rates));
  const d = new Draft();
  const line = putLine(d, id);
  const ends = d.basketOf(id).endsOn;
  if (plan) d.setItem(line, { amounts: plan.amounts.map((a, n) => ({ from: n ? a.from : ALWAYS, amount: back(a.amount) })), repeat: [repeatFrom(dayFromDate(plan.first), plan.every, ends)], dueDate: null, fromWalletId: plan.walletId });
  else d.setItem(line, { repeat: [] });
  setPeriods(d, id, periods);
  await d.save();
}

/** Marks a stretch as missed or paid before Dredda. Where it overlaps an older one, it wins. */
export async function addPeriod(_uid: string, id: string, p: PaymentPeriod): Promise<Undo> {
  const d = new Draft();
  d.setChange({ kind: p.kind, itemId: p.side === 'put' ? putLine(d, id) : sideLine(d, id, 'in'), from: p.from, to: p.to, note: p.note || null });
  return d.save();
}

export async function removePeriod(_uid: string, _id: string, periodId: string): Promise<void> {
  const d = new Draft();
  d.undoChange(periodId);
  await d.save();
}

/** Takes one of its entries back; the wallet follows. */
export async function removeInvestmentEntry(_uid: string, entryId: string, _ctx?: CurrencyContext): Promise<void> {
  const d = new Draft();
  d.removeEntry(entryId);
  await d.save();
}

/** A return that will not come: it stops showing as overdue. */
export async function markMissed(_uid: string, id: string, due: string): Promise<Undo> {
  const d = new Draft();
  miss(d, id, [due]);
  return d.save();
}

export async function unmarkMissed(_uid: string, id: string, due: string): Promise<void> {
  const d = new Draft();
  d.clearState(sideLine(d, id, 'in'), due, ['missed']);
  await d.save();
}

/** Closes it, with what came back going into a wallet. Undo puts it back. */
export async function closeInvestment(_uid: string, investment: { id: string; name: string }, c: { way: CloseInvestmentWay; amount: number; date: Date; walletId: string | null }, _ctx?: CurrencyContext): Promise<Undo> {
  const d = new Draft();
  const on = dayFromDate(c.date);
  if (c.amount > 0 && c.walletId) addMoney(d, investment, 'closing', { amount: c.amount, date: c.date, walletId: c.walletId, note: '' });
  const b = d.basketOf(investment.id);
  d.setBasket(investment.id, { status: 'closed', investment: { ...b.investment!, closed: { on, how: ({ out: 'money_taken_out', sold: 'share_sold', failed: 'failed' } as const)[c.way], note: null } } });
  // Nothing more is due from it.
  const line = d.itemOf(sideLine(d, investment.id, 'in'));
  if (line.repeat?.length) d.setItem(line.id, { repeat: line.repeat.map((r, n) => (n === line.repeat!.length - 1 ? { ...r, until: r.until && r.until < on ? r.until : on } : r)) });
  return d.save();
}

/** Takes an investment and its plan off every page. Its entries stay in Transactions. */
export async function removeInvestment(_uid: string, id: string): Promise<void> {
  const d = new Draft();
  d.setBasket(id, { visibility: 'deleted' });
  await d.save();
}

// ---- From an expense already recorded ----

/** Counts an expense already recorded as money put into an investment. No wallet moves: the money left when it was recorded. */
export async function linkExpenseToInvestment(_uid: string, investmentId: string, entryId: string): Promise<Undo> {
  const d = new Draft();
  d.setEntry(entryId, { forItemId: putLine(d, investmentId), unplannedWhy: null });
  return d.save();
}

export async function unlinkExpense(_uid: string, entryId: string): Promise<void> {
  const d = new Draft();
  d.setEntry(entryId, { forItemId: null });
  await d.save();
}

/** A new investment whose money put in is an expense already recorded. */
export async function investmentFromExpense(
  _uid: string,
  expense: { id: string; date: Date },
  v: { name: string; runBy: string; notes: string; plan: InvestmentPlan | null },
  ctx: CurrencyContext,
): Promise<{ id: string; undo: Undo }> {
  const d = new Draft();
  const e = d.entryOf(expense.id);
  const id = makeInvestment(d, { name: v.name, runBy: v.runBy, notes: v.notes, amount: 0, startDate: expense.date, walletId: null, endDate: null, capitalBackOn: null, already: null, plan: null }, ctx.base);
  setReturns(d, id, v.plan, e.amount, []);
  d.setEntry(expense.id, { forItemId: putLine(d, id), unplannedWhy: null });
  return { id, undo: await d.save() };
}

/** An investment's entry changed in place: its amount, day, wallet or note. */
export async function editInvestmentEntry(_uid: string, entryId: string, m: { amount: number; date: Date; walletId: string; note: string }, _ctx?: CurrencyContext): Promise<void> {
  const d = new Draft();
  const e = d.entryOf(entryId);
  const day = dayFromDate(m.date);
  d.setEntry(entryId, { amount: m.amount, description: m.note.trim(), [e.type === 'out' ? 'fromWalletId' : 'toWalletId']: m.walletId, ...(day === e.day ? {} : { ...when(m.date), month: monthOf(day) }) });
  await d.save();
}
