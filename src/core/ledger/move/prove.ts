// The proof: every figure today's Dredda shows, beside the same figure from
// the ledger. A difference either has a reason or is a failure. Pure.
//
// Today's figures come from today's own code (itemOccurrenceDetail for a
// month's plan), not from a second copy of its rules.

import { itemOccurrenceDetail } from '@/src/core/shared/budget/monthBudget';
import { oneTimeMonth } from '@/src/core/shared/budget/paidEarly';
import { dayOfReturn } from '@/src/core/shared/budget/investmentReturns';
import { planLines } from '@/src/core/shared/firestore/debtPlanItems';
import { REPAYMENTS_BASKET_ID } from '@/src/core/shared/firestore/debtSchedule';
import { bookOf, type Book } from '../book';
import { addMonths, lastDay, monthOf } from '../days';
import { balances, debtFigures, investmentFigures, monthFigures, savedIn } from '../figures';
import { lineState } from '../lineState';
import { round } from '../make';
import { duesOf } from '../periods';
import type { Day, Item, Month } from '../types';
import { UNACCOUNTED, type Converted } from './convert';
import type { OldRecords } from './records';
import { dayFrom } from './schedule';

export type Group = 'Wallet balances' | 'Left on each debt' | 'Each month, as recorded' | 'Paid on each line' | 'Investments' | 'Days a return was due' | 'Plan of each line, month by month' | 'Due day of each line' | 'Paid on each line, month by month' | 'Repayments still planned' | 'Saved so far' | 'Records kept' | 'Links';

export interface Compared {
  group: Group;
  key: string;
  label: string;
  today: number | string;
  ledger: number | string;
  same: boolean;
  /** Why it is meant to differ. null on a difference: a failure. */
  reason: string | null;
}

export interface Proof {
  compared: Compared[];
  /** Differences with no reason. The move stops when there is one. */
  failures: Compared[];
  /** Payments whose period matches no due day. */
  unmatched: { itemId: string; name: string; entryId: string; period: string | null; amount: number }[];
  /** Lines Dredda will call late on the day of the move, apart from investments. */
  late: { itemId: string; name: string; due: Day; left: number }[];
  /** Spending and income each month, by today's rules and by the ledger's. */
  months: { month: Month; today: { income: number; spending: number }; ledger: { income: number; spending: number; unplanned: number } }[];
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.011;
const sum = <T>(list: T[], of: (x: T) => number) => round(list.reduce((n, x) => n + of(x), 0));

export function prove(old: OldRecords, { ledger, report }: Converted, now: Date): Proof {
  const zone = ledger.ledger.timeZone;
  const today = dayFrom({ toDate: () => now }, zone)!;
  const book: Book = bookOf({
    ledger: ledger.ledger,
    wallets: ledger.wallets,
    entries: ledger.entries,
    baskets: ledger.baskets,
    items: ledger.items,
    changes: ledger.changes,
    months: [],
    rateOn: (currency, day) => [...ledger.rates].sort((a, b) => (a.id < b.id ? -1 : 1)).reduce<number | null>((hit, r) => (r.rates[currency] && (hit == null || r.id <= day) ? r.rates[currency] : hit), null),
  });
  const compared: Compared[] = [];
  const say = (group: Group, key: string, label: string, a: number | string, b: number | string, reason: string | null = null) => {
    const same = typeof a === 'number' && typeof b === 'number' ? near(a, b) : a === b;
    compared.push({ group, key, label, today: a, ledger: b, same, reason: same ? null : (report.reasons[key] ?? reason) });
  };

  // ---- wallets
  const worked = balances(book);
  const real = old.accounts.filter((a) => a.id !== UNACCOUNTED);
  for (const a of real) say('Wallet balances', `wallet:${a.id}`, a.name, round(a.currentBalance), worked.get(a.id) ?? 'missing');

  // ---- debts
  const loanSaid = (id: string) => report.reasons[`debt:${id}`] ?? null;
  for (const d of old.debts) {
    const status = d.status ?? 'active';
    const open = status === 'active';
    say('Left on each debt', `debt:${d.id}`, d.name, open || d.currentBalance ? round(d.currentBalance) : 0, debtFigures(book, d.id, today).left, loanSaid(d.id) ?? (d.interest ? 'Interest is worked out to today. The stored figure is from the last repayment.' : null));
  }

  // ---- each month, as recorded: nothing reinterpreted, only added up
  const counted = old.transactions.filter((t) => !t.excluded);
  const moves = old.transfers.filter((t) => t.fromAccountId !== UNACCOUNTED && t.toAccountId !== UNACCOUNTED);
  const dayMonth = (t: { date: { toDate(): Date } }) => monthOf(dayFrom(t.date, zone)!);
  const money = book.active.filter((e) => e.type !== 'adjustment' && e.type !== 'off_book');
  const monthsSeen = [...new Set([...counted.map(dayMonth), ...moves.map(dayMonth), ...money.map((e) => monthOf(e.day))])].sort();
  for (const m of monthsSeen) {
    const here = counted.filter((t) => dayMonth(t) === m);
    const now2 = money.filter((e) => monthOf(e.day) === m);
    say('Each month, as recorded', `month:${m}:in`, `${m}, money in`, sum(here.filter((t) => t.direction === 'Inflow' && !t.isFrozenSavings), (t) => t.amount), sum(now2.filter((e) => e.type === 'in'), (e) => e.amount));
    say('Each month, as recorded', `month:${m}:out`, `${m}, money out`, sum(here.filter((t) => t.direction === 'Outflow' && !t.isFrozenSavings), (t) => t.amount), sum(now2.filter((e) => e.type === 'out'), (e) => e.amount));
    const then = moves.filter((t) => dayMonth(t) === m);
    say('Each month, as recorded', `month:${m}:moved`, `${m}, moved between wallets`, sum(then, (t) => t.amount), sum(now2.filter((e) => e.type === 'transfer'), (e) => e.amount));
    say('Each month, as recorded', `month:${m}:fees`, `${m}, fees`, sum(then, (t) => t.charges ?? 0), sum(now2, (e) => e.fee));
  }

  // ---- lines
  const item = new Map(ledger.items.map((i) => [i.id, i]));
  const bucket = new Map(old.baskets.map((b) => [b.id, b]));
  const linkOf = (t: (typeof counted)[number]) => t.bucketItem?.itemId ?? t.incomeLineId ?? null;
  const linked = new Map<string, typeof counted>();
  for (const t of counted) {
    const id = linkOf(t);
    if (id) linked.set(id, [...(linked.get(id) ?? []), t]);
  }
  const paidOn = (i: Item) => {
    const list = (i.direction === 'in' ? book.entriesFrom : book.entriesFor).get(i.id) ?? [];
    return list.filter((e) => e.type !== 'off_book' && (i.direction !== 'in' || e.type === 'in'));
  };
  const nameOf = (i: { name: string; goalId?: string }) => `${bucket.get(i.goalId ?? '')?.name ?? 'Income'}: ${i.name}`;
  const allLines = [...old.items.map((i) => ({ id: i.id, label: nameOf(i) })), ...old.incomeLines.filter((l) => !old.items.some((i) => i.id === l.id)).map((l) => ({ id: l.id, label: nameOf(l) }))];
  for (const l of allLines) {
    const i = item.get(l.id);
    const before = sum(linked.get(l.id) ?? [], (t) => t.amount);
    say('Paid on each line', `line:${l.id}`, l.label, before, i ? sum(paidOn(i), (e) => e.amount) : 'not here', !i && !before ? 'An old copy of a repayment nothing plans any more.' : null);
  }

  // ---- plans, month by month: every month a line has run, and the next three
  const allocated = (id: string, m: Month) => sum(old.allocations.filter((a) => !a.revertedAt), (a) => (a.to?.kind === 'item' && a.to.itemId === id && a.to.month === m ? a.amount : 0) - (a.from?.kind === 'item' && a.from.itemId === id && a.from.month === m ? a.amount : 0));
  const first = [monthOf(today), ...monthsSeen, ...old.items.map((o) => dayFrom(o.dueDate, zone)).filter((x): x is Day => x != null).map(monthOf)].sort()[0];
  const upTo = addMonths(monthOf(today), 3);
  const unmatched: Proof['unmatched'] = [];
  for (const o of old.items) {
    const i = item.get(o.id);
    const b = bucket.get(o.goalId) ?? null;
    // Lines that are now a loan's or an investment's own money are compared there.
    if (!i || !b || o.goalId === REPAYMENTS_BASKET_ID || o.visibility === 'deleted') continue;
    const { dues, unmatched: loose } = duesOf(book, i, lastDay(upTo));
    for (const u of loose) unmatched.push({ itemId: i.id, name: nameOf(o), entryId: u.entryId, period: u.period, amount: u.amount });
    const once = oneTimeMonth(o, b);
    const paidIn = (m: Month) => sum((linked.get(o.id) ?? []).filter((t) => (once ?? (t.forMonth || t.month || dayMonth(t))) === m), (t) => t.amount);
    for (let m = first; m <= upTo; m = addMonths(m, 1)) {
      const then = itemOccurrenceDetail(o, m, b);
      const here = dues.filter((d) => (d.period ? d.period.slice(0, 7) : d.due && monthOf(d.due)) === m && d.state !== 'skipped');
      const paidThen = paidIn(m);
      // An archived basket shows only the months something was recorded in.
      const shown = then && (!b.archived || paidThen > 0);
      const plan = shown ? round(then.planned + allocated(o.id, m)) : 0;
      const planNow = sum(here.filter(() => !b.archived || paidThen > 0), (d) => d.plan);
      const key = `plan:${o.id}:${m}`;
      const label = `${nameOf(o)}, ${m}`;
      if (plan || planNow) say('Plan of each line, month by month', key, label, plan, planNow, report.reasons[`line:${o.id}`] && i.basketId !== o.goalId ? 'It is part of the debt or investment now.' : null);
      if (shown && then.due && here.length) say('Due day of each line', `due:${o.id}:${m}`, label, then.dates.map((d) => dayFrom({ toDate: () => d }, zone)).join(', '), here.map((d) => d.due).join(', '));
      const extra = sum(loose.filter((u) => u.period === m), (u) => u.amount);
      const paidNow = round(sum(here, (d) => d.paid) + extra);
      if (paidThen || paidNow) say('Paid on each line, month by month', `paid:${o.id}:${m}`, label, paidThen, paidNow, report.reasons[`line:${o.id}`] ?? null);
    }
  }

  // ---- debts' plans
  for (const d of old.debts) {
    const then = planLines(d, now).map((l) => `${dayFrom(l.dueDate, zone)} ${round(l.amount)}`).sort();
    const now2 = (book.itemsIn.get(d.id) ?? [])
      .filter((i) => i.direction === (d.direction === 'owed' ? 'in' : 'out'))
      .flatMap((i) => duesOf(book, i, `${Number(today.slice(0, 4)) + 40}-12-31`).dues)
      .filter((x) => x.due && x.state === 'planned' && x.plan > 0.5 && x.paid < x.plan - 0.5)
      .map((x) => `${x.due} ${x.plan}`)
      .sort();
    if (then.length || now2.length) say('Repayments still planned', `repay:${d.id}`, d.name, then.join(', '), now2.join(', '));
  }

  // ---- investments
  for (const v of old.investments) {
    const mine = counted.filter((t) => t.linkedInvestmentId === v.id);
    const put = (t: (typeof mine)[number]) => t.investmentPart === 'put_in' || t.investmentPart === 'reinvested';
    const f = investmentFigures(book, v.id);
    say('Investments', `put:${v.id}`, `${v.name}, put in`, round((v.opening?.putIn ?? 0) + sum(mine.filter(put), (t) => t.amount)), f.putIn);
    say('Investments', `back:${v.id}`, `${v.name}, returned`, round((v.opening?.returned ?? 0) + sum(v.settled ?? [], (q) => q.amount) + sum(mine.filter((t) => !put(t)), (t) => t.amount)), f.returned);
    if (!v.plan || v.closed) continue;
    const answered = new Set([...mine.map((t) => t.investmentDue), ...(v.settled ?? []).map((q) => q.due), ...(v.missed ?? []), ...(v.covers ?? []).flatMap((c) => c.days)]);
    const marked = (k: Day) => (v.periods ?? []).some((p) => p.side === 'return' && p.from <= k && k <= p.to);
    const from = dayFrom(v.plan.from, zone)!;
    const end = [dayFrom(v.endDate, zone), dayFrom(v.capitalBackOn, zone)].filter(Boolean).sort()[0];
    const open: Day[] = [];
    let due = 0;
    for (let n = 0; n < 11_000; n += 1) {
      const k = dayFrom({ toDate: () => dayOfReturn(v.plan!.first.toDate(), v.plan!.every, n) }, zone)!;
      if (k >= today || (end && k > end)) break;
      if (k < from) continue;
      due += 1;
      if (!answered.has(k) && !marked(k)) open.push(k);
    }
    const line = ledger.items.find((i) => i.basketId === v.id && i.direction === 'in' && i.repeat?.length);
    const { dues, unmatched: loose } = line ? duesOf(book, line, today) : { dues: [], unmatched: [] };
    const before = dues.filter((d) => d.due! < today);
    for (const u of loose) unmatched.push({ itemId: line!.id, name: v.name, entryId: u.entryId, period: u.period, amount: u.amount });
    say('Days a return was due', `due:${v.id}`, `${v.name}, days due so far`, due, before.length);
    const unpaid = before.filter((d) => d.state === 'planned' && d.paid < 0.005).map((d) => d.due!);
    say('Days a return was due', `open:${v.id}`, `${v.name}, days with nothing paid`, open.join(', ') || 'none', unpaid.join(', ') || 'none');
  }

  // ---- savings
  for (const g of old.baskets.filter((b) => b.type === 'Savings')) {
    const s = g.savingsPlan?.start;
    const wallet = s ? real.find((a) => a.id === s.walletId) : null;
    const began = !s || !wallet ? 0 : s.mode === 'amount' ? s.value : (Math.max(0, wallet.currentBalance) * (s.mode === 'all' ? 100 : s.value)) / 100;
    const mine = new Set(old.items.filter((i) => i.goalId === g.id).map((i) => i.id));
    const added = sum(counted.filter((t) => t.bucketItem && mine.has(t.bucketItem.itemId)), (t) => (t.type === 'Savings' && t.direction === 'Outflow' ? t.amount : t.isFrozenSavings ? t.amount : 0)) + sum(moves.filter((t) => t.bucketItem && mine.has(t.bucketItem.itemId)), (t) => t.amount);
    say('Saved so far', `saved:${g.id}`, g.name, round(began + added), sum([...savedIn(book, g.id).values()], (n) => n));
  }

  // ---- nothing lost
  const ids = new Set(ledger.entries.map((e) => e.id));
  const stays = (name: string, list: { id: string }[], has: (id: string) => boolean) => say('Records kept', `kept:${name}`, name, list.length, list.filter((x) => has(x.id)).length);
  stays('Transactions', old.transactions, (id) => ids.has(id));
  stays('Transfers between wallets', moves, (id) => ids.has(id));
  stays('Transfers that explained missing money', old.transfers.filter((t) => !moves.includes(t)), (id) => Boolean(report.became[`transfers/${id}`]));
  stays('Repayments', old.repayments, (id) => ids.has(id) || Boolean(report.became[`repayments/${id}`]));
  const has = (list: { id: string }[]) => {
    const s = new Set(list.map((x) => x.id));
    return (id: string) => s.has(id);
  };
  stays('Wallets', real, has(ledger.wallets));
  stays('Categories', old.categories, has(ledger.categories));
  stays('Baskets', old.baskets.filter((b) => b.id !== REPAYMENTS_BASKET_ID), has(ledger.baskets));
  stays('Debts', old.debts, has(ledger.baskets));
  stays('Investments', old.investments, has(ledger.baskets));
  stays('Income lines', old.incomeLines, has(ledger.items));
  stays('Balance checks', old.reconciliations, has(ledger.checks));
  stays('Lines', old.items.filter((i) => i.goalId !== REPAYMENTS_BASKET_ID), has(ledger.items));
  stays('Plans moved', old.allocations, has(ledger.changes));
  stays('History', old.activity, has(ledger.history));

  const nowhere = [
    ...ledger.entries.flatMap((e) => [e.forItemId, e.sourceItemId].filter((x): x is string => Boolean(x && !item.has(x)))),
    ...ledger.entries.flatMap((e) => e.walletIds.filter((w) => !book.wallet.has(w))),
    ...ledger.entries.flatMap((e) => e.explainsIds.filter((x) => !ids.has(x))),
    ...ledger.items.filter((i) => !book.basket.has(i.basketId)).map((i) => i.id),
    ...ledger.items.flatMap((i) => i.paidBy.flatMap((p) => p.by.map((x) => x.itemId)).filter((x) => !item.has(x))),
    ...ledger.baskets.filter((b) => b.insideId && (!book.basket.has(b.insideId) || book.basket.get(b.insideId)!.insideId)).map((b) => b.id),
    ...ledger.changes.flatMap((c) => [c.itemId, c.toItemId].filter((x): x is string => Boolean(x && !item.has(x)))),
  ];
  say('Links', 'links', 'Links that point at nothing', 0, nowhere.length);
  const bare = ledger.baskets.filter((b) => b.type !== 'debt' && b.type !== 'investment' && !ledger.items.some((i) => i.basketId === b.id));
  say('Links', 'bare', 'Baskets with no line', 0, bare.length);

  const late = ledger.items
    .filter((i) => i.visibility === 'visible' && book.basket.get(i.basketId)?.visibility === 'visible' && book.basket.get(i.basketId)?.type !== 'investment')
    .flatMap((i) => duesOf(book, i, today).dues.map((d) => ({ i, d, s: lineState(book, i, d, today) })))
    .filter((x) => x.s.is === 'late')
    .map(({ i, d, s }) => ({ itemId: i.id, name: `${book.basket.get(i.basketId)!.name}: ${i.name}`, due: d.due!, left: s.left }));

  const months = monthsSeen.map((m) => {
    const f = monthFigures(book, m);
    const t = counted.filter((x) => (x.forMonth || x.month || dayMonth(x)) === m);
    const inHome = (x: (typeof t)[number]) => {
      const c = book.wallet.get(x.accountId)?.currency ?? ledger.ledger.homeCurrency;
      return c === ledger.ledger.homeCurrency ? x.amount : x.amount * (x.rateToBase ?? book.rateOn?.(c, today) ?? 0);
    };
    return { month: m, today: { income: sum(t.filter((x) => x.type === 'Income'), inHome), spending: sum(t.filter((x) => x.type === 'Expense'), inHome) }, ledger: { income: f.income, spending: f.spending, unplanned: f.unplanned } };
  });
  return { compared, failures: compared.filter((c) => !c.same && !c.reason), unmatched, late, months };
}
