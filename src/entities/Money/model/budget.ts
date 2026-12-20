// Budget (handover, Budget page 107296): one month, built by itself from the
// baskets. Dreda's buildMonthBudget and monthTotals work the month out; this
// turns their result into what the page shows. Pure; tested in
// test/moneyBudget.test.ts with the design's sample month.

import type { FieldDef } from '@/src/core/shared/listQuery/engine';
import { addMonths, itemOccurrenceDetail, monthKeyOf, type BudgetItemLike, type ItemMonth, type MonthBudget } from '@/src/core/shared/budget/monthBudget';
import type { CadenceBasket } from '@/src/core/shared/budget/cadence';
import type { MonthTotals } from '@/src/core/shared/budget/monthTotals';
import { amount, shortMonth } from './format';
import { monthWord } from './baskets';
import { spendableOf, type HomeWallet } from './home';

export type MonthWhen = 'past' | 'this' | 'next' | 'later';

export function monthWhen(month: string, now: Date): MonthWhen {
  const current = monthKeyOf(now);
  if (month < current) return 'past';
  if (month === current) return 'this';
  return month === addMonths(current, 1) ? 'next' : 'later';
}

/** One recorded entry the page lists (display currency, always positive). */
export interface BudgetTx {
  id: string;
  date: Date;
  month: string;
  name: string;
  amount: number;
  walletId: string;
  categoryId: string | null;
  type: string;
  /** Paid for a basket item. */
  linked: boolean;
}

/** What a basket is, for the lines the page writes about it. */
export interface BudgetBasketInfo {
  id: string;
  /** Regular (it comes back) or a one-time basket. */
  regular: boolean;
  deadline: Date | null;
}

export interface BudgetInput {
  month: string;
  now: Date;
  budget: MonthBudget;
  totals: MonthTotals;
  wallets: HomeWallet[];
  baskets: BudgetBasketInfo[];
  /** Entries in this month and the five before it. */
  txs: BudgetTx[];
  /** The days of income that comes bit by bit, and of savings (see quietDates). */
  dates?: ItemDates;
}

// ---- Small helpers ----

const r = (n: number) => Math.round(n);
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** "Mon 28 Dec" */
export const dayWord = (d: Date) => `${WEEKDAY[d.getDay()]} ${d.getDate()} ${shortMonth(d)}`;
/** "Dec 2026" */
export const monthShortYear = (month: string) => `${monthWord(month).slice(0, 3)} ${month.slice(0, 4)}`;
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

type Flow = 'expense' | 'income' | 'savings' | 'transfer';
const flowOf = (type: ItemMonth['type']): Flow => (type === 'Income' ? 'income' : type === 'Savings' ? 'savings' : type === 'Transfer' ? 'transfer' : 'expense');

/** Days by item id. */
export type ItemDates = Map<string, Date[]>;

/** Dreda's month budget gives no days to income that comes bit by bit, or to
 *  savings set aside. The page still says when the next one is expected, so
 *  its days are read from the same rule (itemOccurrenceDetail). Income with
 *  only one day in the month is left out: "bit by bit" has no set day. */
export function quietDates(month: string, buckets: (CadenceBasket & { id: string; type?: string })[], itemsByBucket: Record<string, (BudgetItemLike & { id: string })[]>): ItemDates {
  const out: ItemDates = new Map();
  for (const b of buckets) {
    if (b.type !== 'Income' && b.type !== 'Savings') continue;
    for (const item of itemsByBucket[b.id] ?? []) {
      if (!item.dueDate) continue;
      const dates = itemOccurrenceDetail(item, month, b)?.dates ?? [];
      if (dates.length > (b.type === 'Income' ? 1 : 0)) out.set(item.id, dates);
    }
  }
  return out;
}

/** Each occurrence of an item this month, and whether the money so far covers it. */
function occurrences(i: ItemMonth, quiet?: ItemDates): { date: Date; amount: number; paid: boolean }[] {
  const dates = (i.dueDates.length ? i.dueDates : i.due ? [i.due] : (quiet?.get(i.itemId) ?? [])).slice().sort((a, b) => a.getTime() - b.getTime());
  if (!dates.length) return [];
  const unit = i.available / dates.length;
  const covered = i.closed ? dates.length : unit > 0 ? Math.floor((i.actual + 0.5) / unit) : dates.length;
  return dates.map((date, n) => ({ date, amount: unit, paid: n < covered }));
}

const live = (b: MonthBudget) => b.items.filter((i) => !i.archived || i.actual !== 0);

// ---- The card ----

export interface BudgetCard {
  tone: 'brand' | 'dark' | 'graphite';
  label: string;
  figure: number;
  /** "Already in" and "Still to come" (this month). */
  rows: { label: string; value: number }[];
  /** "You plan to use 529 000", "12 000 more than expected". */
  line: string | null;
  /** How far the thin line is filled, 0 to 1 (null: no line). */
  share: number | null;
}

function cardOf(when: MonthWhen, t: MonthTotals, planned: number): BudgetCard {
  if (when === 'this')
    return {
      tone: 'brand',
      label: 'Money you expect',
      figure: t.income.expected,
      rows: [
        { label: 'Already in', value: t.income.received },
        { label: 'Still to come', value: t.income.notYetReceived },
      ],
      line: null,
      share: null,
    };
  if (when === 'past') {
    const diff = r(t.income.received - t.income.expected);
    return {
      tone: 'graphite',
      label: 'Money that came in',
      figure: t.income.received,
      rows: [],
      line: Math.abs(diff) < 1 ? 'As expected' : `${amount(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than expected`,
      share: t.income.expected > 0 ? Math.min(1, t.income.received / t.income.expected) : 1,
    };
  }
  return {
    tone: 'dark',
    label: 'Money you expect',
    figure: t.income.expected,
    rows: [],
    line: `You plan to use ${amount(planned)}`,
    share: t.income.expected > 0 ? Math.min(1, planned / t.income.expected) : planned > 0 ? 1 : 0,
  };
}

// ---- The figures ----

export type StatIconName = 'expenses' | 'savings' | 'notPlanned' | 'unplanned' | 'every' | 'once' | 'over' | 'left' | 'often' | 'month';

export interface BudgetFigure {
  key: string;
  icon: StatIconName;
  label: string;
  /** A shorter label where there is little room. */
  short?: string;
  value: number;
  /** Shown in place of the amount: a count or a name. */
  text?: string;
  /** A plain line, or a link when href is set. */
  sub: string;
  href: string | null;
}

/** Expenses that are not unplanned: what the baskets paid. */
const plannedSpent = (b: MonthBudget, t: MonthTotals) => Math.max(0, t.expenses.spent - b.flows.unplannedSpent);

function figuresOf(input: BudgetInput, when: MonthWhen): BudgetFigure[] {
  const { budget: b, totals: t, month } = input;
  const unplannedHref = `/budget/unplanned?month=${month}`;
  const notPlanned: BudgetFigure =
    t.leftToPlan >= -0.5
      ? { key: 'not-planned', icon: 'notPlanned', label: 'Not planned yet', value: Math.max(0, t.leftToPlan), sub: t.leftToPlan > 0.5 ? 'In no basket yet' : 'Every franc has a basket', href: null }
      : { key: 'over', icon: 'over', label: 'Over by', value: -t.leftToPlan, sub: 'More than you expect', href: null };
  const unplanned: BudgetFigure = { key: 'unplanned', icon: 'unplanned', label: 'Unplanned spending', short: 'Unplanned', value: b.flows.unplannedSpent, sub: 'See what it was', href: unplannedHref };

  if (when === 'this') return [notPlanned, unplanned];

  if (when === 'past') {
    const left = t.availableNowRaw;
    return [
      { key: 'expenses', icon: 'expenses', label: 'Expenses', value: t.expenses.spent, sub: `Of ${amount(t.expenses.planned)} planned`, href: null },
      {
        key: 'savings',
        icon: 'savings',
        label: 'Savings',
        value: t.savings.saved,
        sub: t.savings.planned > 0 && t.savings.saved >= t.savings.planned - 0.5 ? 'All done' : `Of ${amount(t.savings.planned)} planned`,
        href: null,
      },
      unplanned,
      left >= 0
        ? { key: 'left', icon: 'left', label: 'Left over', value: left, sub: 'Not spent or saved', href: null }
        : { key: 'left', icon: 'over', label: 'Spent more than came in', value: -left, sub: 'Taken from what you had', href: null },
    ];
  }

  // Next month and later: what comes back, the biggest one-time basket, savings, and whether it fits.
  const info = new Map(input.baskets.map((x) => [x.id, x]));
  const groups = b.buckets.filter((g) => !g.archived && g.planned > 0);
  const flowOfGroup = (g: (typeof groups)[number]) => flowOf(g.items[0]?.type ?? 'Expense');
  const spending = groups.filter((g) => flowOfGroup(g) === 'expense');
  const regular = spending.filter((g) => info.get(g.bucketId)?.regular !== false);
  const once = spending.filter((g) => info.get(g.bucketId)?.regular === false).sort((a, c) => c.planned - a.planned)[0];
  const saving = groups.filter((g) => flowOfGroup(g) === 'savings');
  const out: BudgetFigure[] = [
    {
      key: 'every',
      icon: 'every',
      label: 'Every month',
      value: regular.reduce((s, g) => s + g.planned, 0),
      sub: `${regular.length} ${regular.length === 1 ? 'basket' : 'baskets'}`,
      href: null,
    },
  ];
  if (once) {
    const end = info.get(once.bucketId)?.deadline ?? null;
    out.push({ key: 'once', icon: 'once', label: once.name, value: once.planned, sub: end ? `Ends ${end.getDate()} ${monthWord(monthKeyOf(end))}` : 'One time', href: null });
  }
  out.push({ key: 'savings', icon: 'savings', label: 'Savings', value: t.savings.planned, sub: saving.map((g) => g.name).join(', ') || 'Nothing planned', href: null });
  out.push(notPlanned);
  return out;
}

// ---- Where the money goes ----

export type ChartTone = 'paid' | 'saved' | 'togo' | 'open' | 'over';

export interface ChartBar {
  key: string;
  label: string;
  /** Where the bar starts (bars stand on each other, like steps). */
  base: number;
  total: number;
  parts: { tone: ChartTone; value: number }[];
  strong: boolean;
}

export interface BudgetChart {
  title: string;
  top: number;
  ticks: number[];
  /** Whether anything can still be "Still to go" (not in a past month). */
  toGo: boolean;
  bars: ChartBar[];
}

/** A round top for the axis: 400k, 600k, 1.2m. */
function niceTop(n: number): number {
  if (n <= 0) return 100000;
  const pow = 10 ** Math.floor(Math.log10(n));
  for (const step of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) if (step * pow >= n) return step * pow;
  return 10 * pow;
}

function chartOf(input: BudgetInput, when: MonthWhen): BudgetChart {
  const { budget: b, totals: t } = input;
  // A past month shows what happened, not what was planned.
  const past = when === 'past';
  const exp = past ? t.expenses.spent : t.expenses.planned;
  const sav = past ? t.savings.saved : t.savings.planned;
  const paid = past ? exp : Math.min(exp, plannedSpent(b, t));
  const saved = Math.min(sav, t.savings.saved);
  const income = when === 'past' ? t.income.received : t.income.expected;
  const open = income - exp - sav;
  const top = niceTop(Math.max(income, exp + sav));
  const bars: ChartBar[] = [
    {
      key: 'expenses',
      label: 'Expenses',
      base: 0,
      total: exp,
      parts: [
        { tone: 'paid', value: paid },
        { tone: 'togo', value: exp - paid },
      ],
      strong: false,
    },
    {
      key: 'savings',
      label: 'Savings',
      base: exp,
      total: sav,
      parts: [
        { tone: 'saved', value: saved },
        { tone: 'togo', value: sav - saved },
      ],
      strong: false,
    },
    open >= 0
      ? { key: 'open', label: when === 'past' ? 'Left over' : 'Not planned', base: exp + sav, total: open, parts: [{ tone: 'open', value: open }], strong: false }
      : { key: 'open', label: 'Over', base: income, total: -open, parts: [{ tone: 'over', value: -open }], strong: false },
    {
      key: 'all',
      label: 'In all',
      base: 0,
      total: Math.max(income, exp + sav),
      parts: [
        { tone: 'paid', value: paid },
        { tone: 'togo', value: exp - paid },
        { tone: 'saved', value: saved },
        { tone: 'togo', value: sav - saved },
        // Going over is already inside expenses and savings here.
        ...(open >= 0 ? [{ tone: 'open' as const, value: open }] : []),
      ],
      strong: true,
    },
  ];
  const title = income > 0 ? `Where your ${amount(income)} ${when === 'past' ? 'went' : 'goes'}` : `Where your money ${when === 'past' ? 'went' : 'goes'}`;
  return { title, top, ticks: [0, 0.25, 0.5, 0.75, 1].map((f) => r(top * f)), bars, toGo: !past };
}

// ---- Money to move ----

export interface MoveRow {
  key: string;
  toName: string;
  fromName: string;
  amount: number;
  by: Date | null;
  /** "for Roof repair", "for 4 payments". */
  forWhat: string;
  /** New entry, filled in (this month only). */
  href: string | null;
}

function movesOf(input: BudgetInput, when: MonthWhen): MoveRow[] {
  if (when === 'past') return [];
  const { budget: b, now, wallets } = input;
  const name = (id: string | null) => wallets.find((w) => w.id === id)?.name ?? 'A wallet';
  const today = dayStart(now);
  const items = live(b).filter((i) => !i.closed);
  const out: MoveRow[] = [];

  // Savings and moves the baskets plan, one row per pair of wallets.
  const monthEnd = (() => {
    const [y, m] = input.month.split('-').map(Number);
    return new Date(y, m, 0);
  })();
  const outgoing = new Map<string, number>();
  const pairs = new Map<string, MoveRow & { fromId: string; toId: string; type: string; baskets: string[] }>();
  for (const i of items) {
    if (i.type !== 'Savings' && i.type !== 'Transfer') continue;
    if (!i.toAccountId || !i.accountId || i.toAccountId === i.accountId) continue;
    const left = i.available - i.actual;
    if (left <= 0.5) continue;
    // A set aside has no day of its own: it is due by the end of the month.
    const by = occurrences(i, input.dates).find((o) => !o.paid)?.date ?? i.due ?? monthEnd;
    outgoing.set(i.accountId, (outgoing.get(i.accountId) ?? 0) + left);
    const key = `${i.accountId}>${i.toAccountId}`;
    const was = pairs.get(key);
    if (was) {
      was.amount += left;
      if (was.by && by < was.by) was.by = by;
      if (!was.baskets.includes(i.bucketName)) was.baskets.push(i.bucketName);
    } else
      pairs.set(key, { key: `plan-${key}`, fromId: i.accountId, toId: i.toAccountId, type: i.type, toName: name(i.toAccountId), fromName: name(i.accountId), amount: left, by, forWhat: '', href: null, baskets: [i.bucketName] });
  }
  for (const p of pairs.values()) {
    const q = new URLSearchParams({ type: p.type === 'Savings' ? 'savings' : 'transfer', from: p.fromId, to: p.toId, amount: String(r(p.amount)) });
    out.push({ key: p.key, toName: p.toName, fromName: p.fromName, amount: p.amount, by: p.by, forWhat: `for ${p.baskets.join(' and ')}`, href: when === 'this' ? `/new?${q.toString()}` : null });
  }

  // This month only: a wallet that cannot cover the payments still due from it.
  if (when === 'this') {
    const due = new Map<string, { date: Date; amount: number }[]>();
    for (const i of items) {
      if (i.type !== 'Expense' || !i.accountId) continue;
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
      const q = new URLSearchParams({ type: 'transfer', from: from.id, to: w.id, amount: String(Math.ceil(short)) });
      out.push({
        key: `short-${w.id}`,
        toName: w.name,
        fromName: from.name,
        amount: short,
        by: by < today ? today : by,
        forWhat: `for ${payments.length} ${payments.length === 1 ? 'payment' : 'payments'}`,
        href: `/new?${q.toString()}`,
      });
    }
  }
  return out.sort((a, c) => (a.by?.getTime() ?? 0) - (c.by?.getTime() ?? 0));
}

// ---- Coming up, or the biggest surprises ----

export interface DayRow {
  key: string;
  date: Date;
  name: string;
  detail: string;
  amount: number;
  income: boolean;
}

export interface DatedList {
  title: string;
  rows: DayRow[];
  seeAll: string | null;
}

function datedOf(input: BudgetInput, when: MonthWhen, unplanned: BudgetTx[]): DatedList {
  const { budget: b, now, wallets } = input;
  const name = (id: string | null) => wallets.find((w) => w.id === id)?.name ?? '';
  if (when === 'past')
    return {
      title: 'Biggest surprises',
      rows: [...unplanned]
        .sort((a, c) => c.amount - a.amount)
        .slice(0, 4)
        .map((t) => ({ key: t.id, date: t.date, name: t.name, detail: name(t.walletId), amount: t.amount, income: false })),
      seeAll: `/budget/unplanned?month=${input.month}`,
    };
  const today = dayStart(now);
  const rows: DayRow[] = [];
  for (const i of live(b)) {
    if (i.closed || (i.type !== 'Expense' && i.type !== 'Income')) continue;
    const income = i.type === 'Income';
    const wallet = name(income ? (i.toAccountId ?? i.accountId) : i.accountId);
    occurrences(i, input.dates).forEach((o, n) => {
      if (o.paid || (when === 'this' && o.date < today)) return;
      rows.push({
        key: `${i.key}-${n}`,
        date: o.date,
        name: i.name,
        detail: [income ? 'Money in' : i.bucketName, wallet].filter(Boolean).join(', '),
        amount: o.amount,
        income,
      });
    });
  }
  rows.sort((a, c) => a.date.getTime() - c.date.getTime() || a.name.localeCompare(c.name));
  return { title: 'Coming up', rows: rows.slice(0, 5), seeAll: '/payments' };
}

// ---- The baskets ----

export interface BasketTile {
  id: string;
  name: string;
  flow: Flow;
  /** Paid, in or saved (planned, for a month ahead). */
  figure: number;
  of: number;
  share: number;
  /** "78% paid", "7 items", "2 000 less than planned". */
  word: string;
  /** "Over" when it went past its plan. */
  over: number;
}

function tilesOf(input: BudgetInput, when: MonthWhen): BasketTile[] {
  const flowRank: Record<Flow, number> = { expense: 0, income: 1, savings: 2, transfer: 3 };
  const tiles = input.budget.buckets
    .filter((g) => (!g.archived && g.planned > 0) || g.actual > 0)
    .map((g): BasketTile => {
      const flow = flowOf(g.items[0]?.type ?? 'Expense');
      const doneWord = flow === 'income' ? 'in' : flow === 'savings' ? 'saved' : flow === 'transfer' ? 'moved' : 'paid';
      const of = g.available;
      const over = flow === 'expense' ? Math.max(0, g.actual - of) : 0;
      if (when === 'next' || when === 'later') {
        const dated = g.items.flatMap((i) => (i.dueDates.length ? i.dueDates : i.due ? [i.due] : []));
        const first = dated.length ? Math.min(...dated.map((d) => d.getDate())) : null;
        const last = dated.length ? Math.max(...dated.map((d) => d.getDate())) : null;
        const count = `${g.items.length} ${g.items.length === 1 ? 'item' : 'items'}`;
        const days = first === null ? '' : first === last ? `, ${first} ${monthWord(input.month)}` : `, ${first} to ${last} ${monthWord(input.month)}`;
        return { id: g.bucketId, name: g.name, flow, figure: of, of, share: 0, word: `${count}${days}`, over: 0 };
      }
      if (when === 'past') {
        const diff = r(g.actual - of);
        const word = Math.abs(diff) < 1 ? `As planned` : flow === 'expense' ? (diff > 0 ? `${amount(of)} was planned` : `${amount(-diff)} less than planned`) : `${pct(g.actual, of)}% ${doneWord}`;
        return { id: g.bucketId, name: g.name, flow, figure: g.actual, of, share: of > 0 ? Math.min(1, g.actual / of) : 1, word, over };
      }
      return { id: g.bucketId, name: g.name, flow, figure: g.actual, of, share: of > 0 ? Math.min(1, g.actual / of) : 0, word: `${pct(g.actual, of)}% ${doneWord}`, over };
    });
  return tiles.sort((a, c) => flowRank[a.flow] - flowRank[c.flow] || c.of - a.of);
}

// ---- What a past month taught you ----

export interface Lesson {
  icon: 'check' | 'alert' | 'wallet';
  text: string;
}

/** Linked and unplanned spending in each month, from the entries. */
export function spendingByMonth(txs: BudgetTx[]): Map<string, { planned: number; unplanned: number }> {
  const out = new Map<string, { planned: number; unplanned: number }>();
  for (const t of txs) {
    if (t.type !== 'Expense') continue;
    const m = out.get(t.month) ?? { planned: 0, unplanned: 0 };
    if (t.linked) m.planned += t.amount;
    else m.unplanned += t.amount;
    out.set(t.month, m);
  }
  return out;
}

const plannedShare = (m: { planned: number; unplanned: number } | undefined) => (m && m.planned + m.unplanned > 0 ? pct(m.planned, m.planned + m.unplanned) : null);

function lessonsOf(input: BudgetInput, tiles: BasketTile[]): Lesson[] {
  const byMonth = spendingByMonth(input.txs);
  const out: Lesson[] = [];
  const now = plannedShare(byMonth.get(input.month));
  const before = plannedShare(byMonth.get(addMonths(input.month, -1)));
  if (now !== null)
    out.push({
      icon: 'check',
      text: `${now}% of what you spent was planned.${before !== null ? ` In ${monthWord(addMonths(input.month, -1))} it was ${before}%.` : ''}`,
    });
  const worst = tiles.filter((x) => x.over > 0.5).sort((a, c) => c.over - a.over)[0];
  if (worst) out.push({ icon: 'alert', text: `${worst.name} went over by ${amount(worst.over)} FCFA. Keep an eye on it.` });
  const left = input.totals.availableNowRaw;
  if (Math.abs(left) > 0.5)
    out.push({
      icon: 'wallet',
      text: left > 0 ? `${amount(left)} FCFA of what came in was not spent or saved.` : `You spent and saved ${amount(-left)} FCFA more than came in.`,
    });
  return out;
}

// ---- The page ----

export interface BudgetView {
  month: string;
  when: MonthWhen;
  card: BudgetCard;
  figures: BudgetFigure[];
  chart: BudgetChart;
  moves: MoveRow[];
  dated: DatedList;
  baskets: BasketTile[];
  lessons: Lesson[];
}

/** What counts as unplanned spending: an expense in no basket item, or paid
 *  against a basket with nothing planned that month (monthBudget.ts's offPlan). */
export function unplannedOf(input: Pick<BudgetInput, 'month' | 'budget' | 'txs'>): BudgetTx[] {
  const offPlan = new Set(Object.values(input.budget.offPlanByBasket).flatMap((o) => o.transactionIds));
  return input.txs.filter((t) => t.month === input.month && t.type === 'Expense' && (!t.linked || offPlan.has(t.id)));
}

export function budgetView(input: BudgetInput): BudgetView {
  const when = monthWhen(input.month, input.now);
  const planned = input.totals.expenses.planned + input.totals.savings.planned;
  const unplanned = unplannedOf(input);
  const baskets = tilesOf(input, when);
  return {
    month: input.month,
    when,
    card: cardOf(when, input.totals, planned),
    figures: figuresOf(input, when),
    chart: chartOf(input, when),
    moves: movesOf(input, when),
    dated: datedOf(input, when, unplanned),
    baskets,
    lessons: when === 'past' ? lessonsOf(input, baskets) : [],
  };
}

// ---- Choosing a month ----

export interface MonthChoice {
  month: string;
  label: string;
  line: string;
}

/** Next month, this month and the four before it, newest first. */
export function monthChoices(now: Date, txs: BudgetTx[]): MonthChoice[] {
  const current = monthKeyOf(now);
  const byMonth = spendingByMonth(txs);
  return Array.from({ length: 6 }, (_, n) => addMonths(current, 1 - n)).map((month) => {
    const share = plannedShare(byMonth.get(month));
    const line = month === current ? 'This month' : month > current ? 'Next month' : share === null ? 'Nothing spent' : `${share}% planned`;
    return { month, label: monthWord(month, true), line };
  });
}

// ---- Unplanned spending ----

export interface UnplannedView {
  month: string;
  total: number;
  /** Of everything spent in the month, 0 to 1. */
  share: number;
  stats: BudgetFigure[];
  bars: { month: string; label: string; value: number; current: boolean }[];
  trend: string;
  rows: BudgetTx[];
  /** Something bought again and again this month that a basket could plan. */
  idea: PlanIdea | null;
}

export interface PlanIdea {
  name: string;
  count: number;
  total: number;
  categoryId: string;
  walletId: string;
  basketId: string;
  basketName: string;
}

/** Bought this often in a month, it is worth planning. */
const OFTEN = 3;

export function unplannedView(input: { month: string; now: Date; budget: MonthBudget; totals: MonthTotals; baskets: BudgetBasketInfo[]; txs: BudgetTx[] }): UnplannedView {
  const rows = unplannedOf(input).sort((a, c) => c.date.getTime() - a.date.getTime());
  const total = rows.reduce((s, t) => s + t.amount, 0);
  const spent = input.totals.expenses.spent;
  const byMonth = spendingByMonth(input.txs);
  const months = Array.from({ length: 6 }, (_, n) => addMonths(input.month, n - 5));
  const bars = months.map((m) => ({ month: m, label: monthWord(m).slice(0, 3), value: m === input.month ? total : (byMonth.get(m)?.unplanned ?? 0), current: m === input.month }));

  // "Going down since July": how long the last bars have moved one way.
  let trend = 'Not enough months yet to see a trend.';
  const values = bars.map((x) => x.value);
  const last = values.length - 1;
  if (values.filter((v) => v > 0).length >= 3) {
    const down = values[last] < values[last - 1];
    let start = last;
    while (start > 0 && (down ? values[start] < values[start - 1] : values[start] > values[start - 1])) start -= 1;
    trend = start === last ? 'About the same as last month.' : `Going ${down ? 'down' : 'up'} since ${monthWord(bars[start].month)}.`;
  }

  const biggest = rows.reduce<BudgetTx | null>((b, t) => (!b || t.amount > b.amount ? t : b), null);
  const groups = new Map<string, { name: string; count: number; total: number; latest: BudgetTx }>();
  for (const t of rows) {
    const k = t.name.trim().toLowerCase();
    const g = groups.get(k) ?? { name: t.name.trim(), count: 0, total: 0, latest: t };
    g.count += 1;
    g.total += t.amount;
    groups.set(k, g);
  }
  const often = [...groups.values()].filter((g) => g.count > 1).sort((a, c) => c.count - a.count || c.total - a.total)[0];
  const prev = addMonths(input.month, -1);
  const when = monthWhen(input.month, input.now);
  // The basket that already holds this category, if it comes back every month.
  const regular = new Set(input.baskets.filter((b) => b.regular).map((b) => b.id));
  const category = often?.latest.categoryId ?? null;
  const home =
    when === 'this' && often && often.count >= OFTEN && category
      ? input.budget.buckets.find((g) => !g.archived && regular.has(g.bucketId) && g.items.some((i) => i.type === 'Expense' && i.categoryId === category))
      : undefined;
  const idea: PlanIdea | null =
    home && often && category ? { name: often.name, count: often.count, total: often.total, categoryId: category, walletId: often.latest.walletId, basketId: home.bucketId, basketName: home.name } : null;
  const stats: BudgetFigure[] = [
    { key: 'times', icon: 'every', label: 'How many times', value: rows.length, text: String(rows.length), sub: when === 'this' ? `Since 1 ${monthWord(input.month)}` : `In ${monthWord(input.month)}`, href: null },
    { key: 'biggest', icon: 'unplanned', label: 'Biggest', value: biggest?.amount ?? 0, sub: biggest ? `${biggest.name}, ${biggest.date.getDate()} ${shortMonth(biggest.date)}` : 'Nothing yet', href: null },
  ];
  if (often) stats.push({ key: 'often', icon: 'often', label: 'Most often', value: often.total, text: often.name, sub: `${often.count} times, ${amount(often.total)}`, href: null });
  stats.push({ key: 'before', icon: 'month', label: `In ${monthWord(prev)}`, value: byMonth.get(prev)?.unplanned ?? 0, sub: 'The whole month', href: null });
  return { month: input.month, total, share: spent > 0 ? Math.min(1, total / spent) : 0, stats, bars, trend, rows, idea };
}

export const UNPLANNED_LIST_ID = 'budget-unplanned';

export function unplannedFields(rows: BudgetTx[], walletName: (id: string) => string, categoryName: (id: string | null) => string): FieldDef<BudgetTx>[] {
  const uniq = (ids: (string | null)[]) => [...new Set(ids.filter((x): x is string => Boolean(x)))];
  return [
    { id: 'wallet', label: 'Wallet', type: 'select', get: (t) => t.walletId, options: uniq(rows.map((t) => t.walletId)).map((id) => ({ value: id, label: walletName(id) })) },
    { id: 'category', label: 'Category', type: 'select', get: (t) => t.categoryId, options: uniq(rows.map((t) => t.categoryId)).map((id) => ({ value: id, label: categoryName(id) || 'No category' })) },
    { id: 'amount', label: 'Amount', type: 'currency', get: (t) => t.amount },
    { id: 'date', label: 'Date', type: 'date', get: (t) => t.date },
    { id: 'name', label: 'Name', type: 'text', get: (t) => t.name, searchable: true },
  ];
}
