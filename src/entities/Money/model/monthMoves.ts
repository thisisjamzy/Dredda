// Money to move (design page Budget, section 7): the pairs of wallets a
// month needs money moved between, how much has gone, and what is left.
// Three sources: what savings and transfer baskets plan, a wallet that
// cannot cover the payments still due from it, and transfers already made.
// Dredda never works out a transfer's charge. Pure; tested in
// test/moneyBudgetPlan.test.ts.

import { live, monthWhen, occurrences, type BudgetInput } from './budget';
import { spendableOf } from './home';

/** A transfer between two wallets, in the display currency. */
export interface WalletTransfer {
  id: string;
  date: Date;
  fromId: string;
  toId: string;
  amount: number;
  itemId?: string | null;
}

/** "Paid another way": part of a move that no longer has to happen. */
export interface Resolution {
  id: string;
  fromId: string;
  toId: string;
  amount: number;
}

export interface MovePair {
  key: string;
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  kind: 'savings' | 'transfer' | 'short' | 'made';
  total: number;
  moved: number;
  /** Marked as not needed. */
  settled: number;
  left: number;
  by: Date | null;
  /** The last transfer, once nothing is left. */
  doneOn: Date | null;
  /** "for Roof repair", "for 4 payments". */
  forWhat: string;
  /** The basket items it pays, and what each still needs. */
  items: { bucketId: string; itemId: string; left: number }[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function pairsOf(input: BudgetInput): MovePair[] {
  const { budget, now, wallets, month } = input;
  const transfers = input.transfers ?? [];
  const when = monthWhen(month, now);
  const name = (id: string) => wallets.find((w) => w.id === id)?.name ?? 'A wallet';
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m] = month.split('-').map(Number);
  const monthEnd = new Date(y, m, 0);
  const between = (from: string, to: string) => transfers.filter((t) => t.fromId === from && t.toId === to);
  const lastDay = (from: string, to: string) => {
    const days = between(from, to).map((t) => t.date.getTime());
    return days.length ? new Date(Math.max(...days)) : null;
  };
  const settledFor = (from: string, to: string) => (input.resolutions ?? []).filter((x) => x.fromId === from && x.toId === to).reduce((s, x) => s + x.amount, 0);
  const pairs = new Map<string, MovePair>();
  const items = live(budget);

  // What savings and transfer baskets plan, one pair of wallets each.
  for (const i of items) {
    if (i.type !== 'Savings' && i.type !== 'Transfer') continue;
    if (!i.toAccountId || !i.accountId || i.toAccountId === i.accountId) continue;
    const left = i.closed ? 0 : Math.max(0, i.available - i.actual);
    if (left <= 0.5 && i.actual <= 0.5) continue;
    const key = `${i.accountId}>${i.toAccountId}`;
    // A set aside has no day of its own: it is due by the end of the month.
    const by = left > 0.5 ? (occurrences(i, input.dates).find((o) => !o.paid)?.date ?? i.due ?? monthEnd) : null;
    const was = pairs.get(key) ?? {
      key,
      fromId: i.accountId,
      toId: i.toAccountId,
      fromName: name(i.accountId),
      toName: name(i.toAccountId),
      kind: i.type === 'Savings' ? ('savings' as const) : ('transfer' as const),
      total: 0,
      moved: 0,
      settled: 0,
      left: 0,
      by: null,
      doneOn: null,
      forWhat: '',
      items: [],
    };
    was.moved = r2(was.moved + i.actual);
    was.left = r2(was.left + left);
    was.total = r2(was.moved + was.left);
    if (by && (!was.by || by < was.by)) was.by = by;
    if (left > 0.5) was.items.push({ bucketId: i.bucketId, itemId: i.itemId, left: r2(left) });
    const names = was.forWhat ? was.forWhat.slice(4).split(' and ') : [];
    if (!names.includes(i.bucketName)) was.forWhat = `for ${[...names, i.bucketName].join(' and ')}`;
    pairs.set(key, was);
  }

  // Every wallet short of what it needs, covered from wallets with money to
  // spare (James, 27 December 2026): this month from what each holds now, a
  // month ahead from the income planned into each. See walletPlan.
  if (when !== 'past') {
    const plan = walletPlan(input);
    for (const mv of plan.moves) {
      const key = `${mv.fromId}>${mv.toId}`;
      const planned = pairs.get(key);
      if (planned) {
        planned.left = r2(planned.left + mv.amount);
        planned.total = r2(planned.total + mv.amount);
        if (mv.by && (!planned.by || mv.by < planned.by)) planned.by = mv.by;
        continue;
      }
      const moved = when === 'this' ? between(mv.fromId, mv.toId).reduce((s2, t) => s2 + t.amount, 0) : 0;
      pairs.set(key, {
        key,
        fromId: mv.fromId,
        toId: mv.toId,
        fromName: name(mv.fromId),
        toName: name(mv.toId),
        kind: 'short',
        total: r2(mv.amount + moved),
        moved: r2(moved),
        settled: 0,
        left: mv.amount,
        by: mv.by && when === 'this' && mv.by < today ? today : mv.by,
        doneOn: null,
        forWhat: mv.bills.length ? `for ${listNames(mv.bills)}` : 'to cover what is planned from it',
        items: [],
      });
    }
  }

  // Transfers already made between wallets with nothing else to move.
  for (const t of transfers) {
    const key = `${t.fromId}>${t.toId}`;
    const was = pairs.get(key);
    if (was && was.kind !== 'made') continue;
    const moved = r2((was?.moved ?? 0) + t.amount);
    pairs.set(key, { key, fromId: t.fromId, toId: t.toId, fromName: name(t.fromId), toName: name(t.toId), kind: 'made', total: moved, moved, settled: 0, left: 0, by: null, doneOn: null, forWhat: '', items: [] });
  }

  // "Paid another way" takes the place of what was left.
  for (const p of pairs.values()) {
    p.settled = r2(Math.min(p.left, settledFor(p.fromId, p.toId)));
    p.left = r2(p.left - p.settled);
    if (p.left <= 0.5) p.doneOn = lastDay(p.fromId, p.toId);
  }
  const at = (p: MovePair) => (p.left > 0.5 ? (p.by?.getTime() ?? 0) : Number.MAX_SAFE_INTEGER);
  return [...pairs.values()].sort((a, c) => at(a) - at(c) || a.toName.localeCompare(c.toName));
}

export interface MovesView {
  stillToMove: number;
  moved: number;
  pairs: MovePair[];
}

export function movesView(input: BudgetInput): MovesView {
  const pairs = pairsOf(input);
  return { stillToMove: r2(pairs.reduce((s, p) => s + p.left, 0)), moved: r2(pairs.reduce((s, p) => s + p.moved, 0)), pairs };
}

// ---------------------------------------------------------------------------
// What each wallet needs and has (James, 27 December 2026): one place for
// money moves. A bill paid from another wallet no longer counts against the
// wallet it was planned from; money moved in raises what a wallet has; a bill
// paid drops out. Nothing has to be ticked by hand.
// ---------------------------------------------------------------------------

export interface WalletBill {
  key: string;
  name: string;
  basket: string;
  /** Still to pay. */
  amount: number;
  /** The first day still unpaid, or null for one with no date. */
  date: Date | null;
  bucketId: string;
  itemId: string;
  /** A savings or transfer line leaving this wallet. */
  move: boolean;
}

export interface WalletNeed {
  id: string;
  name: string;
  /** This month: spendable now. Ahead: income planned into it that month. */
  has: number;
  needs: number;
  /** needs - has, when above 0. */
  short: number;
  /** has - needs, when above 0. */
  spare: number;
  /** Income planned into it this month (what makes it a source first). */
  income: number;
  bills: WalletBill[];
}

export interface WalletMove {
  fromId: string;
  toId: string;
  amount: number;
  /** The first bill it is for. */
  by: Date | null;
  bills: string[];
}

export interface WalletPlan {
  when: 'this' | 'ahead';
  wallets: WalletNeed[];
  moves: WalletMove[];
  /** Shortfall no wallet has the money to cover. */
  uncovered: number;
}

const listNames = (names: string[]) => (names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`);

export function walletPlan(input: BudgetInput): WalletPlan {
  const { budget, now, wallets, month } = input;
  const when = monthWhen(month, now);
  const ahead = when === 'next' || when === 'later';
  const items = live(budget);
  const bills = new Map<string, WalletBill[]>();
  const income = new Map<string, number>();
  for (const i of items) {
    if (i.closed) continue;
    const left = r2(Math.max(0, i.available - i.actual));
    if (i.type === 'Income') {
      const into = i.toAccountId ?? i.accountId;
      // Ahead: all of it; this month: only what is still to come is not in the balance yet, so it does not count.
      if (into && ahead) income.set(into, r2((income.get(into) ?? 0) + i.available));
      continue;
    }
    if (!i.accountId || left <= 0.5) continue;
    if ((i.type === 'Savings' || i.type === 'Transfer') && i.toAccountId === i.accountId) continue;
    const first = occurrences(i, input.dates).find((o) => !o.paid)?.date ?? i.due ?? null;
    const list = bills.get(i.accountId) ?? [];
    list.push({ key: i.key, name: i.name, basket: i.bucketName, amount: left, date: first, bucketId: i.bucketId, itemId: i.itemId, move: i.type === 'Savings' || i.type === 'Transfer' });
    bills.set(i.accountId, list);
  }
  const order = (a: WalletBill, b: WalletBill) => (a.date?.getTime() ?? Number.MAX_SAFE_INTEGER) - (b.date?.getTime() ?? Number.MAX_SAFE_INTEGER);
  const out: WalletNeed[] = wallets
    .filter((w) => !w.frozen)
    .map((w) => {
      const mine = (bills.get(w.id) ?? []).sort(order);
      // Planned savings and transfers out are moves of their own; only bills need covering here.
      const needs = r2(mine.filter((b) => !b.move).reduce((t, b) => t + b.amount, 0) + mine.filter((b) => b.move).reduce((t, b) => t + b.amount, 0));
      const has = r2(ahead ? (income.get(w.id) ?? 0) : spendableOf(w));
      return { id: w.id, name: w.name, has, needs, short: r2(Math.max(0, needs - has)), spare: r2(Math.max(0, has - needs)), income: income.get(w.id) ?? 0, bills: mine };
    });

  // Cover the shortfalls, the earliest bill first, from income wallets first, then the most spare.
  const spare = new Map(out.map((w) => [w.id, w.spare]));
  const sources = () =>
    out
      .filter((w) => (spare.get(w.id) ?? 0) > 0.5)
      .sort((a, b) => Number(b.income > 0.5) - Number(a.income > 0.5) || (spare.get(b.id) ?? 0) - (spare.get(a.id) ?? 0));
  const moves: WalletMove[] = [];
  let uncovered = 0;
  const shortOnes = out.filter((w) => w.short > 0.5).sort((a, b) => order(a.bills[0] ?? ({} as WalletBill), b.bills[0] ?? ({} as WalletBill)));
  for (const w of shortOnes) {
    let need = Math.ceil(w.short);
    // The bills the move is for: the ones its money runs out on.
    let running = 0;
    const runsOut = w.bills.filter((b) => (running += b.amount) > w.has + 0.5);
    const forBills = runsOut.filter((b) => !b.move).map((b) => b.name);
    // Due by the day its money runs out.
    const by = runsOut.find((b) => b.date)?.date ?? w.bills.find((b) => b.date)?.date ?? null;
    for (const from of sources()) {
      if (need <= 0.5) break;
      const give = Math.min(need, Math.floor(spare.get(from.id) ?? 0));
      if (give <= 0.5) continue;
      spare.set(from.id, (spare.get(from.id) ?? 0) - give);
      moves.push({ fromId: from.id, toId: w.id, amount: give, by, bills: forBills });
      need -= give;
    }
    uncovered = r2(uncovered + Math.max(0, need));
  }
  return { when: ahead ? 'ahead' : 'this', wallets: out, moves, uncovered };
}
