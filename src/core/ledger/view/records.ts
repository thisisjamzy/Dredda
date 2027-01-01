// The ledger, as the records the page models read (src/entities/Money/model
// and the money core kept from Dreda). Pure, and one way: nothing here is
// ever saved. It is the one place that knows both shapes, so a page moves to
// the ledger's own figures by reading the Book instead, and when the last
// one has, this goes (ledger kit L10).

import { Timestamp } from 'firebase/firestore';
import type {
  FirestoreAccount, FirestoreAllocation, FirestoreBucket, FirestoreBucketLineItem, FirestoreCategory, FirestoreDebt, FirestoreIncomeLine, FirestoreInvestment, FirestoreOverspendJustification, FirestoreReconciliation, FirestoreRepayment, FirestoreTransaction, FirestoreTransfer, FundingEntry, ItemKind, Frequency,
} from '@/src/core/shared/firestore/types';
import { basketOfItem, bookOf, type Book } from '../book';
import { dayFromDate, dayIn, lastDay, localDate, monthOf } from '../days';
import { debtFigures, heldBy, unexplainedIn } from '../figures';
import { ALWAYS, round } from '../make';
import { OTHER_INCOME, QUICK_ENTRIES, UNACCOUNTED } from '../move/convert';
import { duesOf, inForce, scheduleOf } from '../periods';
import type { Basket, Behaviour, Category, Change, Check, Day, Entry, Item, PaidBy, Repeat } from '../types';

export interface PageRecords {
  accounts: FirestoreAccount[];
  /** What balance checks found missing and nothing has explained, as the hidden wallet pages know. */
  unaccounted: FirestoreAccount;
  transactions: FirestoreTransaction[];
  transfers: FirestoreTransfer[];
  buckets: FirestoreBucket[];
  itemsByBucket: Record<string, (FirestoreBucketLineItem & { id: string })[]>;
  incomeLines: FirestoreIncomeLine[];
  debts: FirestoreDebt[];
  repayments: Record<string, FirestoreRepayment[]>;
  investments: FirestoreInvestment[];
  allocations: FirestoreAllocation[];
  justifications: FirestoreOverspendJustification[];
  categories: FirestoreCategory[];
}

const at = (d: Day) => Timestamp.fromDate(localDate(d));
const atOrNull = (d: Day | null | undefined) => (d ? at(d) : null);

const WALLET_TYPE = { savings: 'Savings Account', prepaid: 'Prepaid Card', current: 'Current Account', mobile_money: 'Mobile Money', cash: 'Cash', travel: 'Prepaid Card' } as const;
const BUCKET_TYPE = { spending: 'Expense', income: 'Income', savings: 'Savings', transfer: 'Transfer', investment: 'Expense', debt: 'Expense' } as const;
const CADENCE = { day: 'Daily', weekday: 'Custom', week: 'Weekly', two_weeks: 'Custom', twice_a_month: 'Custom', month: 'Monthly', quarter: 'Quarterly', year: 'Yearly' } as const;
const RULE: Partial<Record<Repeat['every'], string>> = { weekday: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', two_weeks: 'FREQ=WEEKLY;INTERVAL=2' };
const FREQUENCY: Record<Repeat['every'], [Frequency, number]> = { day: ['Daily', 1], weekday: ['Weekly', 1], week: ['Weekly', 1], two_weeks: ['Weekly', 2], twice_a_month: ['Monthly', 1], month: ['Monthly', 1], quarter: ['Quarterly', 1], year: ['Yearly', 1] };
const MONTHLY = new Set<Repeat['every']>(['twice_a_month', 'month', 'quarter', 'year']);

const kindOf = (is: Behaviour): ItemKind => (is === 'bit_by_bit' || is === 'if_needed' ? 'allowance' : 'payment');
/** The line that takes what comes in to a debt or an investment, and what goes out of it. */
export const isOuter = (book: Book, b: Basket) => b.type === 'investment' && !(book.itemsIn.get(b.id) ?? []).some((i) => i.direction === 'in');

/** The basket page a line is shown on. An investment's planned money is shown in the basket it sits in. */
export function shownIn(book: Book, item: Item): string | null {
  const b = book.basket.get(item.basketId);
  if (!b || b.type === 'debt') return null;
  if (b.type !== 'investment' || isOuter(book, b)) return b.id;
  return b.insideId && item.direction === 'out' && !item.id.endsWith(':out') ? b.insideId : null;
}

/** How a line says it is paid from something: an income's line, or a loan. */
function fundingOf(book: Book, list: PaidBy[]): FundingEntry[] {
  return list.flatMap((p) => {
    const b = basketOfItem(book, p.itemId);
    if (!b) return [];
    return [{ lineId: b.type === 'debt' ? `debt:${b.id}` : b.type === 'investment' ? `investment:${b.id}` : p.itemId, amount: p.amount }];
  });
}

export function pageRecords(data: Parameters<typeof bookOf>[0] & { categories: Category[] }, ctx: { uid: string; today: Day }): PageRecords {
  const book = bookOf(data);
  const { today } = ctx;
  const now = at(today);

  // ---- wallets

  const openings = new Map<string, number>();
  for (const e of book.active) if (e.type === 'adjustment' && e.reason === 'opening') openings.set(e.walletIds[0], (openings.get(e.walletIds[0]) ?? 0) + (e.toWalletId ? e.amount : -e.amount));
  const kept = new Map<string, number>();
  for (const b of book.baskets) {
    if (b.visibility === 'deleted' || (b.type !== 'savings' && !b.debt?.toYourself)) continue;
    for (const [w, n] of heldBy(book, b.id)) if (book.wallet.get(w)?.type !== 'savings') kept.set(w, (kept.get(w) ?? 0) + n);
  }
  const accounts = book.wallets.filter((w) => w.visibility !== 'deleted').map(
    (w): FirestoreAccount & { use: string | null; cardTone: string | null } => ({
      id: w.id,
      name: w.name,
      shortName: w.shortName ?? undefined,
      type: WALLET_TYPE[w.type],
      currency: w.currency,
      startingBalance: round(openings.get(w.id) ?? 0),
      currentBalance: w.balance,
      notes: w.notes ?? '',
      archived: w.visibility !== 'visible',
      notSpendable: w.blocked,
      frozen: false,
      lockedAmount: round(Math.max(0, kept.get(w.id) ?? 0)),
      use: w.use,
      cardTone: w.colour,
      createdAt: w.createdAt,
      updatedAt: w.updatedAt,
    }),
  );
  const gone = [...unexplainedIn(book)].reduce((n, [w, x]) => {
    const c = book.wallet.get(w)!.currency;
    return n - x * (c === book.ledger.homeCurrency ? 1 : (book.rateOn?.(c, today) ?? 0));
  }, 0);
  const unaccounted = { id: UNACCOUNTED, name: 'Unexplained', type: 'System', currency: book.ledger.homeCurrency, startingBalance: 0, currentBalance: round(gone), notes: '', archived: false, isSystemWallet: true } as FirestoreAccount;

  // ---- entries

  const transactions: (FirestoreTransaction & { charges?: number; unplannedWhy?: Entry['unplannedWhy']; explains?: boolean })[] = [];
  const transfers: FirestoreTransfer[] = [];
  const closedOn = new Map(book.baskets.filter((b) => b.investment?.closed).map((b) => [b.id, b.investment!.closed!.on]));
  const common = (e: Entry) => ({
    id: e.id,
    date: at(e.day),
    description: e.description,
    createdBy: e.createdBy,
    createdAt: e.createdAt,
    loggedAt: e.createdAt,
    // The time the person gave, on the day it happened.
    occurredAt: e.at && dayIsh(e) ? e.at : at(e.day),
    timeSource: 'user' as const,
    updatedAt: e.updatedAt,
    backfillBatchId: e.batchId,
    rateToBase: e.rateToBase ?? undefined,
    rateSource: e.rateSource ? (e.rateSource === 'own' ? ('exchange' as const) : ('market' as const)) : undefined,
  });
  const linkTo = (itemId: string | null, month: string) => {
    const item = itemId ? book.item.get(itemId) : undefined;
    const bucketId = item ? shownIn(book, item) : null;
    return bucketId && bucketId !== OTHER_INCOME ? { bucketId, itemId: item!.id, month } : null;
  };
  const saves = (id: string | null) => Boolean(id && (book.wallet.get(id)?.type === 'savings' || book.wallet.get(id)?.blocked));
  const toSavings = (e: Entry) => book.item.get(e.forItemId ?? '')?.direction === 'hold' || (saves(e.toWalletId) && !saves(e.fromWalletId));
  for (const e of book.active) {
    if (e.type === 'adjustment' || e.type === 'off_book') continue;
    const forB = basketOfItem(book, e.forItemId);
    const fromB = basketOfItem(book, e.sourceItemId);
    const funding = e.type !== 'in' && e.sourceItemId && fromB && fromB.type !== 'savings' ? { fundingLineId: fundingOf(book, [{ itemId: e.sourceItemId, amount: null }])[0]?.lineId ?? null, fundingSource: e.sourceHow === 'chosen' ? ('user' as const) : (e.sourceHow ?? null) } : {};
    if (e.type === 'transfer') {
      transfers.push({ ...common(e), ...funding, forMonth: e.month === monthOf(e.day) ? null : e.month, fromAccountId: e.fromWalletId!, toAccountId: e.toWalletId!, amount: e.amount, charges: e.fee, kind: toSavings(e) ? 'Wallet to savings' : 'Wallet to wallet', goalId: forB?.type === 'savings' ? forB.id : null, notes: '', bucketItem: linkTo(e.forItemId, e.month), ...(e.toAmount == null ? {} : { toAmount: e.toAmount, toCurrency: book.wallet.get(e.toWalletId!)?.currency }) });
      continue;
    }
    const coming = e.type === 'in';
    const b = coming && !e.refund ? fromB : forB;
    const itemId = coming && !e.refund ? e.sourceItemId : e.forItemId;
    const debt = b?.type === 'debt' ? b : null;
    const investment = b?.type === 'investment' && !isOuter(book, b) ? b : null;
    const repays = Boolean(debt && !debt.debt!.toYourself && (debt.debt!.direction === 'owed') === coming);
    const due = investment && coming ? (e.sourcePeriods.at(-1) ?? null) : null;
    transactions.push({
      ...common(e),
      ...funding,
      type: e.type === 'set_aside' ? 'Savings' : coming && !e.refund ? 'Income' : 'Expense',
      direction: coming ? 'Inflow' : 'Outflow',
      accountId: (coming ? e.toWalletId : e.fromWalletId)!,
      categoryId: e.categoryId,
      amount: e.amount,
      // What the wallet really gave: the charges went with it.
      signedAmount: coming ? e.amount : -(e.amount + e.fee),
      charges: e.fee,
      month: e.month,
      forMonth: e.month === monthOf(e.day) ? null : e.month,
      importId: e.importId,
      emergency: e.unplannedWhy === 'emergency',
      unplannedWhy: e.unplannedWhy,
      explains: e.explainsIds.length > 0,
      bucketItem: linkTo(itemId, e.month),
      incomeLineId: coming && b?.id === OTHER_INCOME ? itemId : null,
      incomeSubtype: coming && !e.refund ? (debt ? 'debt_financing' : e.incomeKind === 'other' ? 'other' : 'earned') : null,
      isFrozenSavings: e.type === 'set_aside',
      linkedDebtId: debt?.id ?? null,
      isDebtRepayment: repays,
      debtPart: !debt || debt.debt!.toYourself ? null : debt.debt!.direction === 'owed' ? (coming ? 'back' : 'lent') : coming ? 'borrowed' : 'repaid',
      ...(debt && coming && repays ? { lentInterest: debtFigures(book, debt.id, e.day).interestIn.get(e.id) ?? 0 } : {}),
      linkedInvestmentId: investment?.id ?? null,
      investmentPart: investment ? (coming ? (closedOn.get(investment.id) === e.day && !due ? 'closing' : 'return') : fromB?.id === investment.id ? 'reinvested' : 'put_in') : null,
      investmentDue: due,
    });
  }

  // ---- baskets and their lines

  const buckets: FirestoreBucket[] = [];
  const itemsByBucket: PageRecords['itemsByBucket'] = {};
  const incomeLines: FirestoreIncomeLine[] = [];
  for (const b of book.baskets) {
    if (b.visibility === 'deleted' || b.type === 'debt' || b.id === OTHER_INCOME || b.id === QUICK_ENTRIES) continue;
    if (b.type === 'investment' && !isOuter(book, b)) continue;
    const r = b.repeat.at(-1);
    const own = (book.changesOf.get(b.id) ?? []).filter((c) => c.kind === 'closed' && !c.itemId);
    const s = b.savings;
    buckets.push({
      id: b.id,
      name: b.name,
      description: b.description ?? '',
      totalAmount: 0,
      lineItemCount: 0,
      completedLineItemCount: 0,
      amountCompleted: 0,
      currency: b.currency,
      deadline: b.endsOn ? at(b.endsOn) : b.target?.by ? at(b.target.by) : null,
      archived: b.visibility === 'archived',
      kind: b.repeat.length ? 'Fixed' : 'Variable',
      amountsKind: b.fixed,
      type: BUCKET_TYPE[b.type],
      investment: b.type === 'investment',
      cadence: r ? CADENCE[r.every] : 'Once',
      cadenceRule: r ? ruleOf(r) : null,
      startMonth: b.startsOn ? monthOf(b.startsOn) : null,
      targetAmount: b.target?.amount ?? null,
      incomeWindow: b.income ? { from: b.income.arrivesFromDay, to: b.income.arrivesToDay } : null,
      savingsPlan: s ? { start: s.share ? { walletId: s.share.walletId, mode: s.share.percent === 100 ? 'all' : 'percent', value: s.share.percent } : null, growth: ({ regular: 'schedule', by_date: 'by_date', whenever: 'whenever' } as const)[s.how], floor: s.floor } : null,
      defaultPaidFrom: b.defaults.walletId ? `account:${b.defaults.walletId}` : null,
      categoryId: b.defaults.categoryId,
      fundingLineId: b.defaults.sourceItemId,
      closedMonths: Object.fromEntries(own.map((c) => [c.from, { at: c.createdAt, note: c.note ?? '' }])),
      notes: b.notes ?? '',
      createdAt: b.createdAt,
      updatedAt: b.updatedAt,
    });
    itemsByBucket[b.id] = [];
  }
  for (const i of data.items) {
    if (i.visibility === 'deleted' || i.isTemplate && i.basketId === QUICK_ENTRIES) continue;
    const b = book.basket.get(i.basketId);
    if (!b || b.visibility === 'deleted') continue;
    if (b.type === 'income') incomeLines.push(incomeLineOf(book, i, b));
    const where = shownIn(book, i);
    // A savings basket's own line, made so entries have somewhere to go, is the basket itself.
    if (where && itemsByBucket[where] && !i.id.startsWith('line:')) itemsByBucket[where].push(lineItemOf(book, i, b, where));
  }
  for (const list of Object.values(itemsByBucket)) list.sort((x, y) => x.rank - y.rank);

  // ---- debts

  const debts: FirestoreDebt[] = [];
  const repayments: PageRecords['repayments'] = {};
  for (const b of book.baskets) {
    if (b.type !== 'debt' || b.visibility === 'deleted' || b.debt!.toYourself) continue;
    const made = debtOf(book, b, today, now);
    debts.push(made.debt);
    repayments[b.id] = made.repayments;
  }

  return { accounts, unaccounted, transactions, transfers, buckets, itemsByBucket, incomeLines, debts, repayments, investments: book.baskets.filter((b) => b.type === 'investment' && b.visibility !== 'deleted' && !isOuter(book, b)).map((b) => investmentOf(book, b)), allocations: allocationsOf(book), justifications: justificationsOf(book), categories: data.categories.filter((c) => c.visibility !== 'deleted').map((c) => ({ id: c.id, name: c.name, transactionType: c.type, group: c.group, notes: c.notes ?? '', archived: c.visibility !== 'visible' })) };
}

/** `at` is an instant. Shown only when it falls on the entry's own day here; travel never shifts the day. */
function dayIsh(e: Entry): boolean {
  const d = e.at.toDate();
  return localDate(e.day).toDateString() === d.toDateString();
}

function ruleOf(r: Repeat): string | null {
  if (r.every === 'twice_a_month') return `FREQ=MONTHLY;BYMONTHDAY=${r.days.map((d) => (d >= 31 ? -1 : d)).join(',')}`;
  return RULE[r.every] ?? null;
}

/** What the old shape has no place for, and the forms need. */
export interface LineNow {
  behaviour: Behaviour;
  spendDays: Item['spendDays'];
  amountNow: number;
  dueNow: Timestamp | null;
}
const todayOf = (): Day => dayFromDate(new Date());

function lineItemOf(book: Book, i: Item, b: Basket, bucketId: string): FirestoreBucketLineItem & { id: string } {
  const all = scheduleOf(i, b);
  const last = all.at(-1);
  // How often it repeats changed: the old shape keeps one rhythm, so that is today's, and the months before it are each given their own plan below.
  const since = all.findLastIndex((r) => r.every !== last?.every) + 1;
  const repeat = all.slice(since);
  const first = repeat[0];
  const changesFrom: NonNullable<FirestoreBucketLineItem['changesFrom']> = {};
  const from = (d: Day, patch: (typeof changesFrom)[string]) => (changesFrom[monthOf(d)] = { ...changesFrom[monthOf(d)], ...patch });
  for (const a of i.amounts.slice(1)) from(a.from, { amount: a.amount });
  for (const r of repeat.slice(1)) if (r.days.length === 1) from(r.from, { dueDay: r.days[0] });
  if (i.direction === 'out') for (const k of i.behaviour.slice(1)) from(k.from, { itemKind: kindOf(k.is) });
  const paid = i.paidBy[0]?.from === ALWAYS ? i.paidBy[0] : null;
  for (const p of i.paidBy) if (p !== paid) from(p.from, { funding: fundingOf(book, p.by) });
  const goal = paid?.by.map((p) => basketOfItem(book, p.itemId)).find((x) => x?.type === 'savings') ?? null;

  const out: FirestoreBucketLineItem & LineNow & { id: string } = {
    id: i.id,
    goalId: bucketId,
    investmentId: b.type === 'investment' && b.id !== bucketId ? b.id : null,
    name: i.name,
    description: i.description ?? '',
    amount: i.amounts[0]?.amount ?? 0,
    currency: i.currency ?? b.currency,
    categoryId: i.categoryId ?? undefined,
    accountId: i.direction === 'in' ? i.toWalletId : i.fromWalletId,
    toAccountId: i.direction === 'in' ? null : i.toWalletId,
    charges: i.fee,
    recurrence: first ? { frequency: FREQUENCY[first.every][0], interval: FREQUENCY[first.every][1], rule: first.every === 'two_weeks' ? null : ruleOf(first), endDate: last!.until && !MONTHLY.has(last!.every) ? at(last!.until) : null } : { frequency: 'Once', interval: 1 },
    dueDate: first ? at(MONTHLY.has(first.every) && first.days.length ? dayIn(monthOf(first.from), first.days[0]) : first.from) : atOrNull(i.dueDate),
    retiredAfter: last?.until && MONTHLY.has(last.every) ? monthOf(last.until) : null,
    rank: i.order,
    priority: i.priority ?? 'Medium',
    necessity: i.necessity === 'nice' ? 'NiceToHave' : 'MustHave',
    completed: false,
    completedAt: null,
    expenseId: null,
    itemKind: i.direction === 'out' ? kindOf(i.behaviour[0]?.is ?? 'at_once') : i.direction === 'hold' ? 'set_aside' : i.direction === 'move' ? 'payment' : null,
    incomeMode: i.direction === 'in' ? (i.behaviour.at(-1)?.is === 'bit_by_bit' ? 'trickle' : 'lump_sum') : null,
    confidence: i.certainty ? (i.certainty.is === 'confirmed' ? 'Confirmed' : 'Expected') : null,
    fundedByGoalId: goal?.id ?? null,
    funding: paid && !goal ? fundingOf(book, paid.by) : null,
    subItems: i.checklist.map((c) => ({ id: c.id, name: c.name, amount: (c as { amount?: number }).amount ?? 0, completed: c.done })),
    automation: i.remind ? { mode: 'remind' } : null,
    neededBy: atOrNull(i.neededBy),
    notes: i.notes ?? '',
    visibility: i.visibility,
    status: undefined,
    createdAt: i.createdAt,
    updatedAt: i.updatedAt,
    behaviour: i.behaviour.at(-1)?.is ?? 'at_once',
    spendDays: i.spendDays,
    // What a form shows: as it is now, not as it was at the start.
    amountNow: inForce(i.amounts, todayOf())?.amount ?? i.amounts[0]?.amount ?? 0,
    dueNow: last && MONTHLY.has(last.every) && last.days.length ? at(dayIn(monthOf(last.from), last.days[0])) : null,
  };
  if (since && first) for (const x of duesOf(book, i, first.from).dues) if (x.due && x.due < first.from && x.state === 'planned') {
    const m = monthOf(x.due);
    const had = out.monthOverrides?.[m];
    (out.monthOverrides ??= {})[m] = { amount: round((had?.amount ?? 0) + x.plan), dueDate: had?.dueDate ?? at(x.due) };
  }
  if (Object.keys(changesFrom).length) out.changesFrom = changesFrom;
  // A line due more often than monthly is changed day by day. A month with any changed is that month's own total.
  const days = (book.changesOf.get(i.id) ?? []).filter((c) => c.from.length === 10 && (c.kind === 'changed' || c.kind === 'skipped' || c.kind === 'closed'));
  if (first && days.length) {
    for (const m of new Set(days.map((c) => monthOf(c.from)))) {
      const all = duesOf(book, i, lastDay(m)).dues.filter((x) => x.period?.startsWith(m));
      const on = all.filter((x) => x.state !== 'skipped');
      if (!on.length) (out.excludedMonths ??= []).push(m);
      else if (on.every((x) => x.state === 'closed')) (out.closedFor ??= {})[m] = { closedAt: days[0].createdAt, leftover: 0 };
      else (out.monthOverrides ??= {})[m] = { amount: round(on.reduce((n, x) => n + (x.state === 'closed' ? x.paid : x.plan), 0)), dueDate: null };
    }
  }
  for (const c of book.changesOf.get(i.id) ?? []) {
    if (c.from.length !== 7) continue;
    if (c.kind === 'skipped') (out.excludedMonths ??= []).push(c.from);
    if (c.kind === 'closed') (out.closedFor ??= {})[c.from] = { closedAt: c.createdAt, leftover: 0 };
    if (c.kind === 'changed') {
      if (c.amount != null) (out.monthOverrides ??= {})[c.from] = { amount: c.amount, dueDate: atOrNull(c.due) };
      else if (c.due) (out.scheduleOverrides ??= {})[c.from] = at(c.due);
      if (c.paidBy) (out.fundingOverrides ??= {})[c.from] = fundingOf(book, c.paidBy);
    }
  }
  if (!first) {
    const due = duesOf(book, i, '9999-12-31').dues[0];
    const pays = (i.direction === 'in' ? book.entriesFrom : book.entriesFor).get(i.id) ?? [];
    out.payments = pays.filter((e) => e.type !== 'off_book').map((e) => ({ id: e.id, kind: e.type === 'transfer' ? 'transfer' : 'expense', amount: e.amount, date: at(e.day) }));
    out.actualAmount = due.paid || null;
    out.completed = due.state === 'closed' || (due.plan > 0 && due.paid >= due.plan - 0.5);
    if (out.completed) out.completedAt = at(pays.at(-1)?.day ?? i.dueDate ?? '1970-01-01');
  }
  return out;
}

function incomeLineOf(book: Book, i: Item, b: Basket): FirestoreIncomeLine {
  const line = lineItemOf(book, i, b, b.id);
  const repeat = scheduleOf(i, b);
  const trickle = i.behaviour.at(-1)?.is === 'bit_by_bit';
  return {
    id: i.id,
    name: i.name,
    kind: i.incomeKind ?? 'other',
    mode: trickle ? 'trickle' : 'lump_sum',
    amount: line.amount,
    trickleEvery: null,
    trickleAmount: null,
    cadence: repeat.length ? CADENCE[repeat.at(-1)!.every] : 'Once',
    expectedOn: line.dueDate,
    walletId: i.toWalletId ?? '',
    currency: line.currency,
    legacyBucketId: b.id === OTHER_INCOME ? null : b.id,
    archived: i.visibility !== 'visible' || b.visibility !== 'visible' || Boolean(line.retiredAfter && line.retiredAfter < monthOf(new Date().toISOString().slice(0, 10))),
    changesFrom: Object.fromEntries(Object.entries(line.changesFrom ?? {}).flatMap(([m, c]) => (c.amount == null ? [] : [[m, { amount: c.amount }]]))),
    monthOverrides: Object.fromEntries(Object.entries(line.monthOverrides ?? {}).map(([m, c]) => [m, { amount: c.amount }])),
    forecast: i.certainty?.is === 'forecast' ? { state: i.visibility === 'visible' ? 'planned' : 'not_happened', confidence: confidenceOf(i.certainty.percent) } : null,
    visibility: i.visibility,
    createdAt: i.createdAt,
    updatedAt: i.updatedAt,
  };
}

const confidenceOf = (n: number | null) => (n == null || n < 50 ? ('uncertain' as const) : n < 90 ? ('likely' as const) : ('confirmed' as const));

function debtOf(book: Book, b: Basket, today: Day, now: Timestamp): { debt: FirestoreDebt; repayments: FirestoreRepayment[] } {
  const d = b.debt!;
  const owed = d.direction === 'owed';
  const items = book.itemsIn.get(b.id) ?? [];
  const loanSide = owed ? 'out' : 'in';
  const loanLine = items.find((i) => i.direction === loanSide);
  const entriesOf = (i: Item) => (i.direction === 'in' ? book.entriesFrom : book.entriesFor).get(i.id) ?? [];
  const loans = items.filter((i) => i.direction === loanSide).flatMap(entriesOf);
  const back = items.filter((i) => i.direction !== loanSide).flatMap((i) => entriesOf(i).map((e) => ({ e, i }))).sort((x, y) => (x.e.day < y.e.day ? -1 : 1));
  const f = debtFigures(book, b.id, today);
  const off = back.filter(({ e }) => e.reason === 'written_off' || e.reason === 'let_go').map(({ e }) => e);
  const real = back.filter(({ e }) => !off.includes(e));
  const byWallet = loans.find((e) => e.walletIds.length);
  const walletId = byWallet?.walletIds[0] ?? (owed ? loanLine?.fromWalletId : loanLine?.toWalletId) ?? null;
  const planned = b.status === 'planned';
  const interestPaid = round([...f.interestIn.values()].reduce((n, x) => n + x, 0));
  const paidFrom = (i: Item) => {
    const src = i.paidBy.at(-1)?.by[0]?.itemId;
    const sb = src ? basketOfItem(book, src) : null;
    if (sb?.type === 'debt') return { kind: 'loan' as const, debtId: sb.id };
    if (sb?.type === 'income') return { kind: 'incomeLine' as const, itemId: src!, bucketId: sb.id };
    const w = owed ? i.toWalletId : i.fromWalletId;
    return w ? { kind: 'account' as const, accountId: w } : null;
  };
  const pays = items.filter((i) => i.direction !== loanSide && i.visibility === 'visible');
  const run = pays.find((i) => scheduleOf(i, b).length);
  const next = run ? duesOf(book, run, '2100-12-31').dues.find((x) => x.state === 'planned' && x.paid < x.plan - 0.5) : null;
  const every = run ? scheduleOf(run, b).at(-1)!.every : null;
  const planAmount = run?.amounts.at(-1)?.amount ?? 0;
  const dated = pays.filter((i) => !scheduleOf(i, b).length && i.dueDate).sort((x, y) => (x.dueDate! < y.dueDate! ? -1 : 1));

  const repayments = real.map(({ e, i }): FirestoreRepayment => ({
    id: e.id,
    debtId: b.id,
    amount: e.amount,
    date: at(e.day),
    method: scheduleOf(i, b).length || i.dueDate ? 'planned' : 'manual',
    notes: e.description,
    transactionId: e.type === 'off_book' ? null : e.id,
    toInterest: f.interestIn.get(e.id) ?? 0,
    toPrincipal: round(e.amount - (f.interestIn.get(e.id) ?? 0)),
    createdAt: e.createdAt,
  }));
  const settled = off.length ? { kind: off.at(-1)!.description === 'Cancelled' ? ('cancelled' as const) : ('forgiven' as const), amount: round(off.reduce((n, e) => n + e.amount, 0)), date: at(off.at(-1)!.day), note: off.at(-1)!.description, at: off.at(-1)!.createdAt } : null;
  const left = planned ? 0 : Math.max(0, f.left);
  return {
    repayments,
    debt: {
      id: b.id,
      name: b.name,
      description: b.description ?? '',
      debtType: byWallet || planned ? 'cash' : 'existing',
      accountId: walletId,
      principalAmount: planned ? (loanLine?.amounts.at(-1)?.amount ?? 0) : f.amount,
      currentBalance: left,
      totalRepaid: round(real.reduce((n, { e }) => n + e.amount, 0)),
      interest: d.interest ? { rate: d.interest.rate, ratePeriod: d.interest.ratePeriod, method: d.interest.method, compounding: d.interest.compounding, startDate: at(d.interest.startsOn ?? b.startsOn ?? today) } : null,
      interestAccrued: round(f.interest - interestPaid),
      interestPaid,
      principalRepaid: round(f.paid - interestPaid),
      interestAsOf: now,
      currency: b.currency,
      priority: ({ Low: 'low', Medium: 'medium', High: 'high', Urgent: 'high' } as const)[d.priority ?? 'Medium'],
      startDate: at(b.startsOn ?? loans[0]?.day ?? today),
      paymentPlan: {
        type: run && next ? 'recurring' : 'none',
        ...(run && next
          ? {
              recurring: {
                amount: planAmount,
                interval: ({ week: 'weekly', two_weeks: 'biweekly', month: 'monthly', year: 'yearly' } as const)[every as 'week'] ?? 'monthly',
                nextPaymentDate: at(next.due!),
                isActive: left > 0.5,
                paidFrom: paidFrom(run),
                automation: run.remind ? 'remind' : 'off',
                nextOverride: Math.abs(next.plan - planAmount) > 0.5 && left > next.plan + 0.5 ? { amount: next.plan, date: at(next.due!) } : null,
              },
            }
          : {}),
        scheduled: dated.map((i) => {
          const one = duesOf(book, i, '2100-12-31').dues[0];
          const paid = entriesOf(i).at(-1);
          const all = !i.amounts.length;
          const done = left <= 0.5 || one.state !== 'planned' || (all ? Boolean(paid) && one.paid >= left : one.paid >= one.plan - 0.5);
          // One paid in part stays planned, for what is left of it. No amount: everything left that day.
          const amount = all ? null : done ? one.plan : round(one.plan - one.paid);
          return { id: i.id, date: at(one.due!), amountMode: all ? ('everything' as const) : ('set' as const), amount, paidFrom: paidFrom(i), automation: i.remind ? 'remind' : 'off', note: i.description ?? '', itemId: i.id, repaymentId: done ? (paid?.id ?? i.id) : null };
        }),
      },
      notes: b.notes ?? '',
      lender: d.with ?? '',
      borrowingTransactionId: byWallet?.id ?? null,
      paidOffAt: !planned && f.amount > 0 && left <= 0.5 && back.length ? at(back.at(-1)!.e.day) : null,
      direction: d.direction,
      status: planned ? 'planned' : b.status === 'did_not_happen' ? 'not_happened' : settled && left <= 0.5 ? settled.kind : 'active',
      settledEvent: settled,
      expectedDate: planned ? atOrNull(loanLine?.dueDate) : null,
      expectedAmount: planned ? (loanLine?.amounts.at(-1)?.amount ?? 0) : null,
      expectedWalletId: planned ? walletId : null,
      confidence: planned ? confidenceOf(d.confidence) : undefined,
      plannedRepayments: planned ? dated.map((i) => ({ date: at(i.dueDate!), amount: i.amounts.at(-1)?.amount ?? 0 })) : null,
      archivedAt: b.visibility === 'archived' ? b.updatedAt : null,
      createdAt: b.createdAt,
      updatedAt: b.updatedAt,
    },
  };
}

function investmentOf(book: Book, b: Basket): FirestoreInvestment {
  const v = b.investment!;
  const items = book.itemsIn.get(b.id) ?? [];
  const back = items.find((i) => i.direction === 'in')!;
  const puts = items.filter((i) => i.direction === 'out');
  const put = puts.find((i) => scheduleOf(i, b).length) ?? null;
  const shown = puts.find((i) => shownIn(book, i));
  const before = (list: Entry[] | undefined) => (list ?? []).filter((e) => e.type === 'off_book' && e.reason === 'before_dredda');
  const had = before(book.entriesFrom.get(back.id));
  const putIn = round(puts.flatMap((i) => before(book.entriesFor.get(i.id))).reduce((n, e) => n + e.amount, 0));
  const returned = round(had.filter((e) => !e.sourcePeriods.length).reduce((n, e) => n + e.amount, 0));
  const r = scheduleOf(back, b)[0];
  const changes = [...(book.changesOf.get(back.id) ?? []).map((c) => ({ c, side: 'return' as const })), ...puts.flatMap((i) => (book.changesOf.get(i.id) ?? []).map((c) => ({ c, side: 'put' as const })))];
  const every = (x: Repeat['every']) => (x === 'day' || x === 'weekday' || x === 'week' || x === 'year' ? x : 'month');
  const p = put ? scheduleOf(put, b)[0] : null;
  return {
    id: b.id,
    name: b.name,
    runBy: v.runBy ?? '',
    notes: b.notes ?? '',
    currency: b.currency,
    startDate: at(b.startsOn ?? '2000-01-01'),
    endDate: atOrNull(b.endsOn),
    capitalBackOn: atOrNull(v.capitalBackOn),
    opening: putIn || returned ? { putIn, returned, walletId: null } : null,
    plan: r ? { mode: 'fixed', value: back.amounts.at(-1)?.amount ?? 0, every: every(r.every), first: at(MONTHLY.has(r.every) && r.days.length ? dayIn(monthOf(r.from), r.days[0]) : r.from), from: at(r.from), walletId: back.toWalletId } : null,
    missed: changes.filter(({ c, side }) => c.kind === 'missed' && side === 'return' && c.from === c.to).map(({ c }) => c.from),
    settled: had.flatMap((e) => e.sourcePeriods.map((due) => ({ due, amount: round(e.amount / e.sourcePeriods.length) }))),
    closed: v.closed ? { way: ({ money_taken_out: 'out', share_sold: 'sold', failed: 'failed' } as const)[v.closed.how], date: at(v.closed.on) } : null,
    putPlan: p && put ? { amounts: put.amounts.map((a) => ({ from: a.from === ALWAYS ? p.from : a.from, amount: a.amount })), every: every(p.every) === 'year' ? 'month' : (every(p.every) as 'day'), first: at(p.from), walletId: put.fromWalletId } : null,
    periods: changes.filter(({ c, side }) => (c.kind === 'missed' || c.kind === 'before_dredda') && (c.from !== c.to || side === 'put' || c.kind === 'before_dredda')).map(({ c, side }) => ({ id: c.id, kind: c.kind as 'missed', from: c.from, to: c.to, note: c.note ?? '', side })),
    covers: [
      ...(book.entriesFrom.get(back.id) ?? []).filter((e) => e.type === 'in' && e.sourcePeriods.length > 1).map((e) => ({ entryId: e.id, days: e.sourcePeriods.slice(0, -1) })),
      ...puts.flatMap((i) => book.entriesFor.get(i.id) ?? []).filter((e) => e.type === 'out' && e.forPeriods.length > 1).map((e) => ({ entryId: e.id, days: e.forPeriods.slice(0, -1) })),
    ],
    basketItem: shown ? { bucketId: shownIn(book, shown)!, itemId: shown.id } : null,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  };
}

function allocationsOf(book: Book): FirestoreAllocation[] {
  const end = (itemId: string | null, month: string) => {
    const i = itemId ? book.item.get(itemId) : undefined;
    const bucketId = i ? (shownIn(book, i) ?? i.basketId) : null;
    return bucketId ? { kind: 'item' as const, bucketId, itemId: itemId!, month } : { kind: 'pool' as const };
  };
  // Counted on from a wallet, which a plan only names.
  const wallet = (c: Change) => (c.answers as { walletId?: string } | null)?.walletId ?? null;
  return book.changes.filter((c) => c.kind === 'plan_moved').map((c) => ({
    id: c.id,
    month: c.from,
    months: [...new Set([c.from, c.toPeriod ?? c.from])],
    from: !c.itemId && wallet(c) ? { kind: 'savings' as const, accountId: wallet(c)! } : end(c.itemId, c.from),
    to: end(c.toItemId, c.toPeriod ?? c.from),
    amount: c.amount ?? 0,
    currency: book.ledger.homeCurrency,
    reason: (c.reason ?? 'reallocate_leftover') as FirestoreAllocation['reason'],
    transferId: c.entryId,
    note: c.note ?? '',
    createdBy: c.createdBy,
    createdAt: c.createdAt,
    justificationId: c.groupId,
    revertedAt: c.status === 'undone' ? c.updatedAt : null,
  }));
}

function justificationsOf(book: Book): FirestoreOverspendJustification[] {
  const groups = new Map<string, Change[]>();
  for (const c of book.changes) if (c.kind === 'overspend_explained') groups.set(c.groupId ?? c.id, [...(groups.get(c.groupId ?? c.id) ?? []), c]);
  return [...groups].map(([id, list]) => {
    const c = list[0];
    const a = (c.answers ?? {}) as { awareness?: string; noticedOn?: Day | null; avoidability?: string; otherSources?: FirestoreOverspendJustification['externalSources']; uncovered?: number; followsUp?: string[] };
    const total = round(list.reduce((n, x) => n + (x.amount ?? 0), 0));
    const item = c.itemId ? book.item.get(c.itemId) : undefined;
    return {
      id,
      month: c.from,
      bucketId: c.basketId ?? (item ? (shownIn(book, item) ?? item.basketId) : ''),
      itemId: list.length === 1 ? c.itemId : null,
      currency: book.ledger.homeCurrency,
      overspendAmount: total,
      coveredByAdjustments: 0,
      externalSources: a.otherSources ?? [],
      uncoveredAmount: a.uncovered ?? 0,
      items: list.filter((x) => x.itemId).map((x) => ({ itemId: x.itemId!, overspend: x.amount ?? 0, covered: 0, external: 0, uncovered: 0 })),
      adjustmentIds: [],
      reason: (c.reason ?? 'other') as FirestoreOverspendJustification['reason'],
      awareness: (a.awareness ?? 'conscious') as FirestoreOverspendJustification['awareness'],
      noticedOn: atOrNull(a.noticedOn),
      avoidability: (a.avoidability ?? 'partly') as FirestoreOverspendJustification['avoidability'],
      note: c.note ?? '',
      attachments: [],
      status: c.status === 'undone' ? 'reverted' : 'settled',
      followsUp: a.followsUp ?? [],
      createdBy: c.createdBy,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      revertedAt: c.status === 'undone' ? c.updatedAt : null,
    };
  });
}

/** Balance checks are read only where they are shown, so they come apart from the rest. */
export function checkRecords(checks: Check[], uid: string): FirestoreReconciliation[] {
  return checks.filter((c) => !c.undoneAt).map((c) => {
    const gaps = Object.fromEntries(Object.entries(c.wallets).map(([w, x]) => [w, round(x.held - x.dredda)]));
    const total = round(-Object.values(gaps).reduce((n, x) => n + x, 0));
    return {
      id: c.id,
      uid,
      performedAt: c.at,
      reportedBalances: Object.fromEntries(Object.entries(c.wallets).map(([w, x]) => [w, x.held])),
      ledgerBalancesAtTime: Object.fromEntries(Object.entries(c.wallets).map(([w, x]) => [w, x.dredda])),
      totalGap: total,
      adjustments: { ...gaps, [UNACCOUNTED]: total },
      windowFrom: atOrNull(c.from),
      windowTo: at(c.to),
      notes: c.notes ?? '',
    };
  });
}

