// What a printed or shared page says: a list of transactions (some chosen,
// or a period) or one transaction's receipt. The on-screen preview, the
// print and the PDF all draw from this. Pure; the budget sheet is tested
// in test/moneyBudgetPlan.test.ts.

import type { MonthBudget } from '@/src/core/shared/budget/monthBudget';
import type { MonthTotals } from '@/src/core/shared/budget/monthTotals';
// The model files, not the whole entity: this stays free of the interface, so it can be tested.
import { monthWord, type BasketFlow, type PlanRow } from '@/src/entities/Money/model/baskets';
import { amount, plainWords, signed } from '@/src/entities/Money/model/format';
import { debtFacts, firstLine, interestLines, nextWords, repaymentRows, type DebtView } from '@/src/entities/Money/model/debts';
import { historyRows, investmentFacts, paybackLines, returnLines, returnWords, rowLine, startLine, type InvestmentView } from '@/src/entities/Money/model/investments';
import { basketLabel, categoryLabel, ledgerTotals, listedAmount, type LedgerRow } from '@/src/entities/Money/model/ledger';
import { clockTime, dayMonthYear, shortMonth } from '@/src/shared/lib/dates';
import type { AnalyticsCard } from '@/src/entities/Money/model/analytics';

export interface ListOptions {
  basket: boolean;
  wallet: boolean;
  time: boolean;
  notes: boolean;
}

export interface SheetLine {
  date: string;
  name: string;
  basket: string;
  wallet: string;
  time: string;
  note: string;
  amount: string;
}

export interface ListSheet {
  kind: 'list';
  title: string;
  subtitle: string;
  /** A period shows money in, out and moved; chosen rows show a total. */
  figures: { label: string; value: string }[];
  lines: SheetLine[];
  total: string | null;
  options: ListOptions;
}

export interface ReceiptSheet {
  kind: 'receipt';
  title: string;
  amount: string;
  fields: { label: string; value: string }[];
  footer: string;
}

export interface BudgetSection {
  title: string;
  /** Three amounts a row: planned, done and left. */
  columns: [string, string, string];
  rows: { name: string; values: [string, string, string]; item: boolean }[];
  total: [string, string, string];
  /** "Total" unless it says more. */
  totalLabel?: string;
}

export interface BudgetSheet {
  kind: 'budget';
  title: string;
  subtitle: string;
  /** A line under the title. */
  lead?: string;
  figures: { label: string; value: string }[];
  sections: BudgetSection[];
  /** "Spent without a plan", when shown. */
  unplanned: string | null;
  /** Facts after the tables. */
  fields?: { label: string; value: string }[];
  /** Which amount the small preview has room for; the first unless set. */
  previewColumn?: 0 | 1 | 2;
  footer: string;
}

export type Sheet = ListSheet | ReceiptSheet | BudgetSheet;

const day = (d: Date) => `${d.getDate()} ${shortMonth(d)}`;

function lines(rows: LedgerRow[]): SheetLine[] {
  return rows.map((r) => ({
    date: day(r.date),
    name: r.title,
    basket: basketLabel(r),
    wallet: r.kind === 'transfer' ? categoryLabel(r) : r.wallet,
    time: clockTime(r.date),
    note: r.note,
    amount: r.kind === 'income' ? signed(r.amount) : amount(listedAmount(r)),
  }));
}

/** Some chosen rows: "3 transactions", with a total of what they come to. */
export function chosenSheet(rows: LedgerRow[], owner: string, now: Date, options: ListOptions): ListSheet {
  const t = ledgerTotals(rows);
  const net = t.moneyIn - t.moneyOut;
  return {
    kind: 'list',
    title: rows.length === 1 ? '1 transaction' : `${rows.length} transactions`,
    subtitle: `${owner ? `${owner}, ` : ''}chosen on ${dayMonthYear(now)}`,
    figures: [],
    lines: lines(rows),
    // Money out only reads as a plain total; a mix reads signed.
    total: t.moneyIn === 0 ? amount(t.moneyOut + t.moved) : signed(net),
    options,
  };
}

/** A period's rows: "Transactions, 1 to 15 Dec 2026", with money in, out and moved. */
export function periodSheet(rows: LedgerRow[], period: string, walletName: string | null, owner: string, options: ListOptions): ListSheet {
  const t = ledgerTotals(rows);
  return {
    kind: 'list',
    title: `Transactions, ${period}`,
    subtitle: [owner, walletName ?? 'all wallets'].filter(Boolean).join(', '),
    figures: [
      { label: 'Money in', value: amount(t.moneyIn) },
      { label: 'Money out', value: amount(t.moneyOut) },
      { label: 'Moved', value: amount(t.moved) },
    ],
    lines: lines(rows),
    total: null,
    options,
  };
}

export interface BasketOptions {
  paid: boolean;
  open: boolean;
  dates: boolean;
  wallet: boolean;
}

/** A basket for one month (or the whole of a one-time basket) as a receipt: "Monthly bills, December 2026". */
export function basketSheet(
  b: { name: string; label: string; flow: BasketFlow; rows: PlanRow[]; walletName: (id: string | null) => string },
  owner: string,
  now: Date,
  o: BasketOptions,
): ListSheet {
  const planned = b.rows.reduce((s, r) => s + r.amount, 0);
  const paid = b.rows.reduce((s, r) => s + r.paid, 0);
  const shown = b.rows.filter((r) => (r.done ? o.paid : o.open));
  const [done, todo, left] = b.flow === 'income' ? ['In', 'To come', 'Still to come'] : b.flow === 'savings' ? ['Saved', 'To save', 'Left to save'] : ['Paid', 'To pay', 'Left to pay'];
  return {
    kind: 'list',
    title: b.name,
    subtitle: `${b.label}. ${owner ? `Shared by ${owner}, ` : 'Shared '}${dayMonthYear(now)}`,
    figures: [
      { label: 'Planned', value: amount(planned) },
      { label: done, value: amount(paid) },
      { label: left, value: amount(Math.max(0, planned - paid)) },
    ],
    lines: shown.map((r) => {
      const when = r.done ? r.paidOn : r.due;
      return {
        date: o.dates && when ? `${when.getDate()} ${shortMonth(when)}` : '',
        name: r.name,
        basket: r.done ? done : todo,
        wallet: b.walletName(b.flow === 'income' ? (r.toWalletId ?? r.walletId) : r.walletId),
        time: '',
        note: '',
        amount: amount(r.done ? r.paid : r.amount),
      };
    }),
    total: null,
    options: { basket: true, wallet: o.wallet, time: false, notes: false },
  };
}

export interface BudgetOptions {
  income: boolean;
  expenses: boolean;
  /** Each item under its basket. */
  items: boolean;
  savings: boolean;
  unplanned: boolean;
  wallet: boolean;
}

/** A month's whole budget: "Budget, December 2026", every basket and, if asked, every item. */
export function budgetSheet(b: { month: string; budget: MonthBudget; totals: MonthTotals; walletName: (id: string | null) => string }, owner: string, now: Date, o: BudgetOptions): BudgetSheet {
  const { budget, totals } = b;
  const three = (planned: number, done: number): [string, string, string] => [amount(planned), amount(done), amount(Math.max(0, planned - done))];
  const section = (title: string, type: 'Income' | 'Expense' | 'Savings', columns: BudgetSection['columns']): BudgetSection => {
    const rows: BudgetSection['rows'] = [];
    let planned = 0;
    let done = 0;
    for (const g of budget.buckets) {
      const items = g.items.filter((i) => i.type === type && (i.available > 0.5 || i.actual > 0.5));
      if (!items.length) continue;
      const p = items.reduce((s, i) => s + i.available, 0);
      const d = items.reduce((s, i) => s + i.actual, 0);
      planned += p;
      done += d;
      rows.push({ name: g.name, values: three(p, d), item: false });
      // An income or savings basket with one item says the same thing twice.
      if (!o.items && !o.wallet) continue;
      if (type !== 'Expense' && items.length === 1 && !o.wallet) continue;
      for (const i of items) {
        const wallet = o.wallet ? b.walletName(type === 'Income' ? (i.toAccountId ?? i.accountId) : i.accountId) : '';
        rows.push({ name: [i.name, wallet].filter(Boolean).join(', '), values: three(i.available, i.actual), item: true });
      }
    }
    return { title, columns, rows, total: three(planned, done) };
  };
  const sections: BudgetSection[] = [];
  if (o.income) sections.push(section('Money in', 'Income', ['Expected', 'Came in', 'To come']));
  if (o.expenses) sections.push(section('Expenses', 'Expense', ['Planned', 'Paid', 'Left']));
  if (o.savings) sections.push(section('Savings', 'Savings', ['Planned', 'Saved', 'Left']));
  const over = totals.leftToPlan < -0.5;
  return {
    kind: 'budget',
    title: `Budget, ${monthWord(b.month, true)}`,
    subtitle: `${owner ? `${owner}, ` : ''}${dayMonthYear(now)}`,
    figures: [
      { label: 'Money you expect', value: amount(totals.income.expected) },
      { label: 'Expenses', value: amount(totals.expenses.planned) },
      { label: 'Savings', value: amount(totals.savings.planned) },
      { label: over ? 'Over by' : 'Not planned yet', value: amount(Math.abs(totals.leftToPlan)) },
    ],
    sections: sections.filter((x) => x.rows.length),
    unplanned: o.unplanned ? amount(budget.flows.unplannedSpent) : null,
    footer: 'All amounts are in FCFA. Made with Dredda.',
  };
}

/** The debts on the list, those you owe and those owed to you, with what is left on each. */
export function debtsSheet(debts: DebtView[], owner: string, now: Date): BudgetSheet {
  const add = (rows: DebtView[], of: (v: DebtView) => number) => amount(rows.reduce((s, v) => s + of(v), 0));
  const part = (side: DebtView['side']) => debts.filter((v) => v.side === side);
  const section = (title: string, rows: DebtView[], first: string): BudgetSection => ({
    title,
    columns: [first, 'Paid back', 'Left'],
    rows: rows.flatMap((v) => [
      { name: [v.name, v.lender].filter(Boolean).join(', '), values: [amount(v.principal), amount(v.paid), amount(v.left)] as [string, string, string], item: false },
      { name: nextWords(v).short, values: ['', '', ''] as [string, string, string], item: true },
    ]),
    total: [add(rows, (v) => v.principal), add(rows, (v) => v.paid), add(rows, (v) => v.left)],
  });
  return {
    kind: 'budget',
    title: 'Debts',
    subtitle: `${owner ? `${owner}, ` : ''}${dayMonthYear(now)}`,
    figures: [
      { label: 'You owe', value: add(part('owe'), (v) => v.left) },
      { label: 'Owed to you', value: add(part('owed'), (v) => v.left) },
      { label: 'Interest to come', value: add(part('owe'), (v) => v.interestToCome) },
    ],
    sections: [section('You owe', part('owe'), 'Borrowed'), section('Owed to you', part('owed'), 'Lent')].filter((x) => x.rows.length),
    unplanned: null,
    previewColumn: 2,
    footer: 'All amounts are in FCFA. Made with Dredda.',
  };
}

/** The investments on the list, with what is put in, what came back and what is still to recover. */
export function investmentsSheet(list: InvestmentView[], owner: string, now: Date): BudgetSheet {
  const add = (of: (v: InvestmentView) => number) => amount(list.reduce((s, v) => s + of(v), 0));
  return {
    kind: 'budget',
    title: 'Investments',
    subtitle: `${owner ? `${owner}, ` : ''}${dayMonthYear(now)}`,
    figures: [
      { label: 'Put in', value: add((v) => v.putIn) },
      { label: 'Returns so far', value: add((v) => v.returned) },
      { label: 'Still to recover', value: add((v) => v.left) },
    ],
    sections: list.length
      ? [
          {
            title: 'Investments',
            columns: ['Put in', 'Came back', 'To recover'],
            rows: list.flatMap((v) => [
              { name: v.name, values: [amount(v.putIn), amount(v.returned), amount(v.left)] as [string, string, string], item: false },
              { name: `${rowLine(v)}. ${plainWords(returnWords(v).short)}`, values: ['', '', ''] as [string, string, string], item: true },
            ]),
            total: [add((v) => v.putIn), add((v) => v.returned), add((v) => v.left)],
          },
        ]
      : [],
    unplanned: null,
    previewColumn: 2,
    footer: 'All amounts are in FCFA. Made with Dredda.',
  };
}

/** One investment on paper: its story, what comes next, and its details. */
export function investmentSheet(v: InvestmentView, walletName: (id: string | null) => string, owner: string, now: Date): BudgetSheet {
  const first = startLine(v, walletName);
  const rows = historyRows(v, walletName).reverse();
  const isBack = (r: (typeof rows)[number]) => r.entry?.part === 'return' || r.entry?.part === 'closing';
  const coming = v.due.slice(0, 12);
  const sections: BudgetSection[] = [
    {
      title: 'History',
      columns: ['Put in', 'Came back', 'Returns so far'],
      rows: [
        { name: `Put in, ${first.note}`, values: [plainWords(first.amount), '', ''], item: false },
        ...rows.map((r) => ({ name: `${r.title}, ${r.note}`, values: [isBack(r) || r.missed ? '' : plainWords(r.amount), isBack(r) ? plainWords(r.amount).replace('+', '') : '', amount(r.soFar)] as [string, string, string], item: false })),
      ],
      total: [amount(v.putIn), amount(v.returned), amount(v.returned)],
    },
  ];
  if (coming.length)
    sections.push({
      title: 'Coming up',
      columns: ['', '', 'Expected'],
      rows: coming.map((e) => ({ name: `${day(e.date)} ${e.date.getFullYear()}${e.capital ? ', your money back' : ''}${e.overdue ? ', overdue' : ''}`, values: ['', '', amount(e.amount)] as [string, string, string], item: false })),
      total: ['', '', amount(coming.reduce((s, e) => s + e.amount, 0))],
    });
  return {
    kind: 'budget',
    title: v.name,
    subtitle: `${owner ? `${owner}, ` : ''}${dayMonthYear(now)}`,
    lead: v.open ? (v.runBy ? `Run by ${v.runBy}` : undefined) : returnWords(v).when,
    figures: [
      { label: 'Put in', value: amount(v.putIn) },
      { label: 'Returns so far', value: amount(v.returned) },
      v.open ? { label: 'Still to recover', value: amount(v.left) } : { label: v.profit < 0 ? 'Loss' : 'Profit', value: amount(Math.abs(v.profit)) },
    ],
    sections,
    unplanned: null,
    fields: [...investmentFacts(v, walletName), ...(v.open ? [{ label: 'Returns', value: plainWords(returnLines(v, walletName).title) }, { label: 'Payback', value: paybackLines(v).title }] : [])],
    previewColumn: 2,
    footer: 'All amounts are in FCFA. Made with Dredda.',
  };
}

/** One income in one month, for paper. */
export interface IncomePaper {
  name: string;
  sub: string;
  month: string;
  expected: number;
  received: number;
  planned: number;
  spent: number;
  uses: { name: string; note: string; planned: number; spent: number; word: string }[];
  others: { name: string; date: Date; amount: number }[];
  receipts: { date: Date; amount: number; walletId: string }[];
}

/** One income on paper: what came in, planned against spent, and what was spent outside its plan. */
export function incomeSheet(v: IncomePaper, walletName: (id: string | null) => string, owner: string, now: Date): BudgetSheet {
  const sum = (list: { amount: number }[]) => amount(list.reduce((s, x) => s + x.amount, 0));
  const sections: BudgetSection[] = [
    {
      title: 'Planned',
      columns: ['Planned', 'Spent', 'Difference'],
      rows: v.uses.map((u) => ({ name: `${u.name}, ${u.note}`, values: [amount(u.planned), amount(u.spent), u.word] as [string, string, string], item: false })),
      total: [amount(v.planned), amount(v.uses.reduce((s, u) => s + u.spent, 0)), ''],
    },
  ];
  if (v.others.length) sections.push({ title: 'Unplanned', columns: ['', 'Spent', ''], rows: v.others.map((p) => ({ name: `${p.name}, ${day(p.date)}`, values: ['', amount(p.amount), ''] as [string, string, string], item: false })), total: ['', sum(v.others), ''] });
  if (v.receipts.length) sections.push({ title: 'Money that came in', columns: ['', 'Amount', ''], rows: v.receipts.map((r) => ({ name: [day(r.date), walletName(r.walletId)].filter(Boolean).join(', '), values: ['', amount(r.amount), ''] as [string, string, string], item: false })), total: ['', sum(v.receipts), ''] });
  return {
    kind: 'budget',
    title: v.name,
    subtitle: `${owner ? `${owner}, ` : ''}${monthWord(v.month, true)}, made ${dayMonthYear(now)}`,
    lead: v.sub,
    figures: [
      { label: 'Expected', value: amount(v.expected) },
      { label: 'Came in', value: amount(v.received) },
      { label: 'Spent', value: amount(v.spent) },
    ],
    sections,
    unplanned: null,
    previewColumn: 1,
    footer: 'All amounts are in FCFA. Made with Dredda.',
  };
}

/** Analytics on paper: each question with its figure and what changed, then where the money went. */
export function answersSheet(cards: AnalyticsCard[], line: string, owner: string, now: Date): BudgetSheet {
  return {
    kind: 'budget',
    title: 'Analytics',
    subtitle: `${owner ? `${owner}, ` : ''}${dayMonthYear(now)}`,
    lead: line,
    figures: [],
    sections: [],
    unplanned: null,
    fields: [
      ...cards.map((c) => ({ label: c.title, value: `${amount(c.figure)} ${c.unit}. ${plainWords(c.change.text)}` })),
      ...cards.flatMap((c) => (c.chart.kind === 'shares' ? c.chart.rows.map((r) => ({ label: r.name === 'No basket' ? 'Spent in no basket' : `Spent on ${r.name}`, value: amount(r.value) })) : [])),
    ],
    footer: 'All amounts are in FCFA. Made with Dredda.',
  };
}

/** One debt on paper: what was paid, what is still to pay, and its details. */
export function debtSheet(v: DebtView, walletName: (id: string | null) => string, owner: string, now: Date): BudgetSheet {
  const owed = v.side === 'owed';
  const borrowed = owed ? 'Lent' : 'Borrowed';
  const columns: BudgetSection['columns'] = ['Interest', owed ? 'Amount lent' : 'Amount borrowed', 'Paid'];
  const paid = repaymentRows(v).reverse();
  const first = firstLine(v, walletName);
  const add = <T>(rows: T[], of: (r: T) => number) => amount(rows.reduce((s, r) => s + of(r), 0));
  const interest = interestLines(v);
  const sections: BudgetSection[] = [
    {
      title: 'Repayments',
      columns,
      rows: [
        { name: `${day(v.source.startDate)}, ${first.title.toLowerCase()}`, values: ['', first.amount, ''], item: false },
        ...paid.map((r) => ({ name: `${day(r.date)}${r.walletId ? `, ${walletName(r.walletId)}` : ''}`, values: [amount(r.toInterest), amount(r.toPrincipal), amount(r.amount)] as [string, string, string], item: false })),
      ],
      total: [add(paid, (r) => r.toInterest), add(paid, (r) => r.toPrincipal), add(paid, (r) => r.amount)],
      totalLabel: 'Total repaid',
    },
  ];
  if (v.due.length)
    sections.push({
      title: owed ? 'Still to come' : 'Still to pay',
      columns: [columns[0], columns[1], owed ? 'To come' : 'To pay'],
      rows: v.due.map((e) => ({ name: `${day(e.date)} ${e.date.getFullYear()}${e.overdue ? ', overdue' : ''}`, values: [amount(e.interest), amount(e.amount - e.interest), amount(e.amount)], item: false })),
      total: [add(v.due, (e) => e.interest), add(v.due, (e) => e.amount - e.interest), add(v.due, (e) => e.amount)],
    });
  return {
    kind: 'budget',
    title: v.name,
    subtitle: `${owner ? `${owner}, ` : ''}${dayMonthYear(now)}`,
    lead: v.open ? v.who : nextWords(v).when,
    figures: [
      { label: borrowed, value: amount(v.principal) },
      { label: 'Paid back', value: amount(v.paid) },
      { label: owed ? 'Left to come' : 'Left to pay', value: amount(v.left) },
      { label: 'Interest', value: interest ? interest.title.split(',')[0] : 'None' },
    ],
    sections,
    unplanned: null,
    fields: [...debtFacts(v, walletName), ...(interest ? [{ label: 'Interest', value: interest.title }] : [])],
    previewColumn: 2,
    footer: 'All amounts are in FCFA. Made with Dredda.',
  };
}

export interface ReceiptOptions {
  wallet: boolean;
  notes: boolean;
  budget: boolean;
}

const RECEIPT_TITLE = { expense: 'Expense receipt', income: 'Income receipt', savings: 'Savings receipt', transfer: 'Transfer receipt' } as const;

/** One transaction as a receipt. */
export function receiptSheet(row: LedgerRow, owner: string, options: ReceiptOptions): ReceiptSheet {
  const fields: { label: string; value: string }[] = [];
  if (row.kind === 'transfer') {
    fields.push({ label: 'From', value: row.wallet }, { label: 'To', value: row.toWallet });
    if (row.charge > 0) fields.push({ label: 'Charge', value: amount(row.charge) });
  } else {
    fields.push({ label: 'Item', value: row.title });
    if (row.bucketId) fields.push({ label: 'Basket', value: row.basket });
    if (row.category) fields.push({ label: 'Category', value: row.category });
    if (options.wallet) fields.push({ label: 'Wallet', value: row.wallet });
  }
  fields.push(
    { label: 'Date', value: `${row.date.toLocaleString('en-GB', { weekday: 'short' })} ${dayMonthYear(row.date)}` },
    { label: 'Time', value: clockTime(row.date) },
  );
  if (options.notes && row.note) fields.push({ label: 'Note', value: row.note });
  if (options.budget && row.plan) fields.push({ label: 'In the budget', value: row.plan === 'Planned' ? 'Yes' : 'No' });
  return {
    kind: 'receipt',
    title: RECEIPT_TITLE[row.kind],
    amount: `${amount(listedAmount(row))} FCFA`,
    fields,
    footer: `Recorded in Dredda${owner ? ` by ${owner}` : ''}`,
  };
}

/** A file name such as "dredda-transactions-1-to-15-dec-2026.pdf". */
export function fileName(sheet: Sheet): string {
  const base = sheet.kind === 'receipt' ? `${sheet.title} ${sheet.amount}` : sheet.title;
  const slug = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `dredda-${slug}.pdf`;
}
