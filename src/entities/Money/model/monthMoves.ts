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
  const outgoing = new Map<string, number>();
  for (const i of items) {
    if (i.type !== 'Savings' && i.type !== 'Transfer') continue;
    if (!i.toAccountId || !i.accountId || i.toAccountId === i.accountId) continue;
    const left = i.closed ? 0 : Math.max(0, i.available - i.actual);
    if (left <= 0.5 && i.actual <= 0.5) continue;
    if (left > 0.5) outgoing.set(i.accountId, (outgoing.get(i.accountId) ?? 0) + left);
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

  // This month only: a wallet that cannot cover the payments still due from it.
  if (when === 'this') {
    const due = new Map<string, { date: Date; amount: number }[]>();
    for (const i of items) {
      if (i.closed || i.type !== 'Expense' || !i.accountId) continue;
      for (const o of occurrences(i)) if (!o.paid) due.set(i.accountId, [...(due.get(i.accountId) ?? []), { date: o.date, amount: o.amount }]);
    }
    const need = (id: string) => (due.get(id) ?? []).reduce((s, p) => s + p.amount, 0) + (outgoing.get(id) ?? 0);
    const spare = new Map(wallets.map((w) => [w.id, spendableOf(w) - need(w.id)]));
    for (const w of wallets) {
      const short = -(spare.get(w.id) ?? 0);
      const payments = (due.get(w.id) ?? []).sort((a, c) => a.date.getTime() - c.date.getTime());
      if (short <= 0.5 || !payments.length) continue;
      const from = wallets.filter((x) => x.id !== w.id && (spare.get(x.id) ?? 0) >= short - 0.5).sort((a, c) => (spare.get(c.id) ?? 0) - (spare.get(a.id) ?? 0))[0];
      if (!from) continue;
      spare.set(from.id, (spare.get(from.id) ?? 0) - short);
      const have = spendableOf(w) - (outgoing.get(w.id) ?? 0);
      let running = 0;
      const by = payments.find((p) => (running += p.amount) > have + 0.5)?.date ?? payments[0].date;
      const key = `${from.id}>${w.id}`;
      const planned = pairs.get(key);
      if (planned) {
        planned.left = r2(planned.left + Math.ceil(short));
        planned.total = r2(planned.total + Math.ceil(short));
        continue;
      }
      const moved = between(from.id, w.id).reduce((s, t) => s + t.amount, 0);
      pairs.set(key, {
        key,
        fromId: from.id,
        toId: w.id,
        fromName: from.name,
        toName: w.name,
        kind: 'short',
        total: r2(Math.ceil(short) + moved),
        moved: r2(moved),
        settled: 0,
        left: Math.ceil(short),
        by: by < today ? today : by,
        doneOn: null,
        forWhat: `for ${payments.length} ${payments.length === 1 ? 'payment' : 'payments'}`,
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
