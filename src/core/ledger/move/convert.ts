// The old database to the ledger (docs/build-kit/ledger/LEDGER-BUILD-KIT.md,
// section 8). One pure function: the same records and answers always give
// the same ledger, and nothing is dropped or guessed in silence. What needs
// a person is a question; what was worked out is a note.

import type { Timestamp } from 'firebase/firestore';
import { planLines } from '@/src/core/shared/firestore/debtPlanItems';
import { lineIdOf, REPAYMENTS_BASKET_ID } from '@/src/core/shared/firestore/debtSchedule';
import { addDays, lastDay, monthOf } from '../days';
import { bookOf } from '../book';
import { refusal } from '../entries';
import { balances, debtFigures } from '../figures';
import { ALWAYS, makeBasket, makeCategory, makeChange, makeEntry, makeItem, makeLedger, makeWallet, round, type Stamp } from '../make';
import { byMonth, duesOf, scheduleOf } from '../periods';
import type { Basket, BasketType, Behaviour, Change, Day, Direction, Entry, History, Item, Month, MonthRecord, PaidBy, Period, Wallet } from '../types';
import type { LedgerRecords, MoveAnswers, MoveContext, MoveReport, OldRecords, Question } from './records';
import { amountsFrom, dayFrom, scheduleFrom, type Dated } from './schedule';

export const UNACCOUNTED = 'unjustified';
export const OTHER_INCOME = 'other-income';
export const QUICK_ENTRIES = 'quick-entries';

const WALLET_TYPE: Record<string, Wallet['type']> = { 'Savings Account': 'savings', 'Prepaid Card': 'prepaid', 'Current Account': 'current', 'Mobile Money': 'mobile_money', 'E-wallet': 'mobile_money', Cash: 'cash' };
const BASKET_TYPE: Record<string, BasketType> = { Expense: 'spending', Income: 'income', Savings: 'savings', Transfer: 'transfer' };
const DIRECTION: Record<BasketType, Direction> = { spending: 'out', income: 'in', savings: 'hold', transfer: 'move', debt: 'out', investment: 'out' };
const AFTER_COLON = /^[^:]{3,40}:\s*/;

const nameOf = (description: string | undefined) => (description ?? '').replace(AFTER_COLON, '').trim();
const money = (n: number) => String(round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export interface Converted {
  ledger: LedgerRecords;
  questions: Question[];
  report: MoveReport;
}

export function convert(old: OldRecords, answers: MoveAnswers, ctx: MoveContext): Converted {
  const app = old.settings.app ?? {};
  const zone = (app.timezone as string) || 'Africa/Douala';
  const home = (app.defaultCurrency as string) || 'XAF';
  const stamp: Stamp = { by: ctx.uid, now: ctx.now };
  const day = (t: Dated) => dayFrom(t, zone);
  const today = day(ctx.now)!;

  const questions: Question[] = [];
  const report: MoveReport = { kinds: [], notes: [], reasons: {}, became: {}, left: old.left };
  const because = (key: string, words: string) => {
    if (!report.reasons[key]?.includes(words)) report.reasons[key] = report.reasons[key] ? `${report.reasons[key]} ${words}` : words;
  };
  const note = (words: string) => report.notes.push(words);

  const baskets = new Map<string, Basket>();
  const items = new Map<string, Item>();
  const entries = new Map<string, Entry>();
  const changes = new Map<string, Change>();
  const history: History[] = [];
  const basketAdd = (b: Basket) => baskets.set(b.id, b);
  const itemAdd = (i: Item) => items.set(i.id, i);
  const entryAdd = (e: Entry) => {
    if (entries.has(e.id)) throw new Error(`Two records share the ID ${e.id}.`);
    entries.set(e.id, { ...e, batchId: e.batchId ?? ctx.batchId });
  };
  const past = (recordId: string, kind: History['kind'], at: Timestamp | null | undefined, rest: Partial<History>, id = `${recordId.replace(/\//g, ':')}:${history.length}`) =>
    history.push({ id, recordId, kind, before: null, report: null, at: at ?? ctx.now, by: ctx.uid, ...rest });

  // ---- 1. Wallets

  const real = old.accounts.filter((a) => a.id !== UNACCOUNTED);
  const currencyOf = new Map(real.map((a) => [a.id, a.currency]));
  const nameOfWallet = new Map(real.map((a) => [a.id, a.name]));
  const wallets = real.map((a) =>
    makeWallet(
      {
        id: a.id,
        name: a.name,
        type: WALLET_TYPE[a.type] ?? 'current',
        currency: a.currency,
        shortName: a.shortName ?? null,
        blocked: Boolean(a.frozen || a.notSpendable),
        visibility: a.archived ? 'archived' : 'visible',
        use: ((a as { use?: string }).use ?? null) || null,
        colour: ((a as { cardTone?: string }).cardTone ?? null) || null,
        notes: a.notes || null,
        createdAt: a.createdAt ?? ctx.now,
        updatedAt: a.updatedAt ?? ctx.now,
      },
      stamp,
    ),
  );
  for (const a of real) if (!WALLET_TYPE[a.type]) note(`${a.name} has a wallet type the ledger does not know ("${a.type}"). It comes across as a current account.`);

  // ---- 2. Baskets

  const monthsPaid = new Map<string, Month>();
  for (const t of old.transactions) {
    const id = t.bucketItem?.itemId ?? t.incomeLineId;
    const m = t.forMonth || t.month || monthOf(day(t.date)!);
    if (id && !t.excluded && m > (monthsPaid.get(id) ?? '')) monthsPaid.set(id, m);
  }

  for (const g of old.baskets) {
    if (g.id === REPAYMENTS_BASKET_ID) continue;
    const type: BasketType = g.investment ? 'investment' : (BASKET_TYPE[g.type ?? 'Expense'] ?? 'spending');
    const plan = g.savingsPlan;
    const share = type === 'savings' && plan?.start && plan.start.mode !== 'amount' && currencyOf.has(plan.start.walletId) ? { walletId: plan.start.walletId, percent: plan.start.mode === 'all' ? 100 : plan.start.value } : null;
    const repeats = g.cadence && g.cadence !== 'Once';
    const ends = day(g.deadline);
    basketAdd(
      makeBasket(
        {
          id: g.id,
          type,
          name: g.name,
          currency: g.currency || home,
          description: g.description || null,
          visibility: g.archived ? 'archived' : 'visible',
          startsOn: g.startMonth ? `${g.startMonth}-01` : null,
          // A one-time basket's date is its last line's, so only a repeating one ends.
          // Its last month counts whole, as today.
          endsOn: type !== 'savings' && repeats && ends ? (['Daily', 'Weekly', 'Custom'].includes(g.cadence!) ? ends : lastDay(monthOf(ends))) : null,
          // New lines start from this. Every line that came across has its own schedule.
          repeat: repeats ? [{ from: g.startMonth ? `${g.startMonth}-01` : (day(g.createdAt) ?? today), every: ({ Daily: 'day', Weekly: 'week', Quarterly: 'quarter', Yearly: 'year' } as const)[g.cadence as 'Daily'] ?? 'month', days: ['Daily', 'Weekly'].includes(g.cadence!) ? [] : [1], until: null }] : [],
          target: type === 'savings' && (g.targetAmount || ends) ? { amount: g.targetAmount ?? null, by: ends } : null,
          fixed: g.amountsKind ?? null,
          notes: g.notes || null,
          ...(type === 'savings' ? { savings: { how: plan ? ({ schedule: 'regular', by_date: 'by_date', whenever: 'whenever' } as const)[plan.growth] : 'regular', floor: plan?.floor ?? null, share } } : {}),
          ...(type === 'income' && g.incomeWindow ? { income: { arrivesFromDay: g.incomeWindow.from, arrivesToDay: g.incomeWindow.to } } : {}),
          createdAt: g.createdAt ?? ctx.now,
          updatedAt: g.updatedAt ?? ctx.now,
        },
        stamp,
      ),
    );
    for (const [m, c] of Object.entries(g.closedMonths ?? {})) put(makeChange({ kind: 'closed', basketId: g.id, from: m, note: c.note || null, createdAt: c.at ?? ctx.now }, stamp));
  }

  function put(c: Change) {
    const before = changes.get(c.id);
    // Two things said of one month in the same slot are one change.
    changes.set(c.id, before && before.kind === c.kind ? { ...before, ...Object.fromEntries(Object.entries(c).filter(([, v]) => v != null)) } : c);
  }

  for (const d of old.debts) {
    const status = d.status ?? 'active';
    basketAdd(
      makeBasket(
        {
          id: d.id,
          type: 'debt',
          name: d.name,
          currency: d.currency || home,
          description: d.description || null,
          visibility: d.archivedAt ? 'archived' : 'visible',
          status: status === 'planned' ? 'planned' : status === 'not_happened' ? 'did_not_happen' : status === 'active' ? 'active' : 'closed',
          startsOn: day(d.startDate),
          notes: d.notes || null,
          debt: {
            direction: d.direction ?? 'owe',
            toYourself: false,
            with: d.lender || null,
            interest: d.interest && Number(d.interest.rate) > 0 ? { rate: d.interest.rate, ratePeriod: d.interest.ratePeriod, method: d.interest.method, compounding: d.interest.compounding, startsOn: day(d.interest.startDate) } : null,
            priority: d.priority ? ({ low: 'Low', medium: 'Medium', high: 'High' } as const)[d.priority] : null,
            confidence: d.confidence && status === 'planned' ? { confirmed: 100, likely: 70, uncertain: 30 }[d.confidence] : null,
          },
          createdAt: d.createdAt ?? ctx.now,
          updatedAt: d.updatedAt ?? ctx.now,
        },
        stamp,
      ),
    );
  }

  const outerOf = new Map<string, string>();
  const outers = old.baskets.filter((g) => g.investment);
  for (const i of old.items) if (i.investmentId && outers.some((g) => g.id === i.goalId)) outerOf.set(i.investmentId, i.goalId);
  for (const v of old.investments) {
    basketAdd(
      makeBasket(
        {
          id: v.id,
          type: 'investment',
          name: v.name,
          currency: v.currency || home,
          // With one basket for investments, all of them sit inside it.
          insideId: outerOf.get(v.id) ?? v.basketItem?.bucketId ?? (outers.length === 1 && outerOf.size ? outers[0].id : null),
          startsOn: day(v.startDate),
          endsOn: day(v.endDate),
          notes: v.notes || null,
          status: v.closed ? 'closed' : 'active',
          investment: { runBy: v.runBy || null, capitalBackOn: day(v.capitalBackOn), closed: v.closed ? { on: day(v.closed.date)!, how: ({ out: 'money_taken_out', sold: 'share_sold', failed: 'failed' } as const)[v.closed.way], note: null } : null },
          createdAt: v.createdAt ?? ctx.now,
          updatedAt: v.updatedAt ?? ctx.now,
        },
        stamp,
      ),
    );
  }

  for (const g of old.savingsGoals) {
    if (g.legacyBucketId && baskets.has(g.legacyBucketId)) continue;
    basketAdd(makeBasket({ id: g.id, type: 'savings', name: g.name, currency: currencyOf.get(g.walletId) ?? home, visibility: g.archived ? 'archived' : 'visible', target: { amount: g.target, by: day(g.targetDate) }, savings: { how: 'by_date', floor: null, share: null }, createdAt: g.createdAt ?? ctx.now, updatedAt: g.updatedAt ?? ctx.now }, stamp));
  }

  // ---- 3. Items

  /** The line of a basket that holds one side of its money, made when it has none. */
  const sideId = new Map<string, string>();
  const side = (basketId: string, which: 'in' | 'out' | 'hold'): string => {
    const key = `${basketId}:${which}`;
    const at = sideId.get(key);
    if (at) return at;
    const b = baskets.get(basketId)!;
    const owed = b.debt?.direction === 'owed';
    const words = b.type === 'debt' ? { in: owed ? 'paid back to you' : 'money borrowed', out: owed ? 'money lent' : 'repayments', hold: '' } : { in: b.type === 'investment' ? 'returns' : 'money in', out: 'money put in', hold: 'savings' };
    itemAdd(makeItem({ id: key, basketId, name: which === 'hold' ? b.name : `${b.name}, ${words[which]}`, direction: which, repeat: [], createdAt: b.createdAt, updatedAt: b.updatedAt }, stamp));
    sideId.set(key, key);
    return key;
  };

  const lineOf = (f: { lineId?: string | null; debtId?: string | null; amount?: number | null }): PaidBy | null => {
    const itemId = f.debtId ? (baskets.has(f.debtId) ? side(f.debtId, 'in') : null) : f.lineId?.startsWith('debt:') ? (baskets.has(f.lineId.slice(5)) ? side(f.lineId.slice(5), 'in') : null) : f.lineId?.startsWith('investment:') ? (baskets.has(f.lineId.slice(11)) ? side(f.lineId.slice(11), 'in') : null) : (f.lineId ?? null);
    return itemId ? { itemId, amount: f.amount ?? null } : null;
  };
  const paidBys = (list: { lineId?: string | null; debtId?: string | null; amount?: number | null }[] | null | undefined) => (list ?? []).map(lineOf).filter((x): x is PaidBy => x != null);

  const payments = new Map<string, Map<Month, number>>();
  for (const t of old.transactions) {
    if (!t.bucketItem || t.excluded) continue;
    const of = payments.get(t.bucketItem.itemId) ?? new Map<Month, number>();
    const m = monthOf(day(t.date)!);
    payments.set(t.bucketItem.itemId, of.set(m, (of.get(m) ?? 0) + 1));
  }
  const incomeLine = new Map(old.incomeLines.map((l) => [l.id, l]));
  const WORDS: Record<Behaviour, string> = { at_once: 'Paid at once', in_parts: 'Paid in parts', bit_by_bit: 'Spent bit by bit', if_needed: 'Only if needed' };

  const kindOf = (i: OldRecords['items'][number], basketName: string, direction: Direction, live: boolean): Item['behaviour'] => {
    const most = Math.max(0, ...(payments.get(i.id)?.values() ?? []));
    const stored = i.itemKind === 'allowance' || i.incomeMode === 'trickle' ? 'bit_by_bit' : i.itemKind || direction !== 'out' ? 'at_once' : null;
    let now: Behaviour = stored ?? 'at_once';
    let why = stored ? 'As it is today' : 'No kind was saved';
    if (direction === 'out' && /emergenc/i.test(i.name)) [now, why] = ['if_needed', 'Its name'];
    else if (direction === 'out' && now === 'at_once' && most >= 3) [now, why] = ['bit_by_bit', `${most} payments in one month`];
    const said = answers.behaviour?.[i.id];
    if (said) [now, why] = [said, 'Your answer'];
    if (live && direction === 'out') report.kinds.push({ itemId: i.id, name: i.name, basket: basketName, was: stored ? WORDS[stored] : null, now: WORDS[now], why, differs: stored !== now });
    const out: Item['behaviour'] = [{ from: ALWAYS, is: now }];
    if (!said) for (const [m, c] of Object.entries(i.changesFrom ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))) if (c.itemKind) out.push({ from: `${m}-01`, is: c.itemKind === 'allowance' ? 'bit_by_bit' : 'at_once' });
    return out;
  };

  const PAYS: Direction[] = ['out', 'hold', 'move'];
  const rebuilt = new Map<string, NonNullable<MoveAnswers['rebuildDebts']>[number]>((answers.rebuildDebts ?? []).map((r) => [r.newId, r]));
  const makeRebuilt = (r: NonNullable<MoveAnswers['rebuildDebts']>[number]) => {
    const first = old.transactions.filter((t) => [...r.moneyInEntryIds, ...r.repaymentEntryIds].includes(t.id)).map((t) => day(t.date)!).sort()[0];
    basketAdd(makeBasket({ id: r.newId, type: 'debt', name: r.name, currency: home, status: 'closed', visibility: 'archived', startsOn: first ?? null, debt: { direction: r.direction, toYourself: false, with: null, interest: null, priority: null, confidence: null } }, stamp));
  };
  for (const r of rebuilt.values()) if (!baskets.has(r.newId)) makeRebuilt(r);

  /** Copies of debt repayments nothing plans any more. They are not brought across (issue 32). */
  const dropped: string[] = [];
  const planned = new Map(old.debts.flatMap((d) => planLines(d, ctx.now.toDate()).map((l) => [l.id, { debt: d, line: l }] as const)));

  for (const i of old.items) {
    let basketId = i.goalId;
    const g = old.baskets.find((b) => b.id === i.goalId) ?? null;
    let repayment = false;
    if (i.goalId === REPAYMENTS_BASKET_ID) {
      repayment = true;
      const paid = Boolean(i.payments?.length || i.completed || (i.actualAmount ?? 0) > 0);
      if (!paid && !planned.has(i.id)) {
        dropped.push(i.id);
        continue;
      }
      basketId = i.debtId ?? '';
      if (!baskets.has(basketId)) {
        // The debt is gone but its line is here: rebuilt, closed.
        const name = i.name.replace(/, \d{1,2} \w{3}$/, '');
        makeRebuilt({ newId: basketId || `lost:${i.id}`, name, direction: 'owe', moneyInEntryIds: [], repaymentEntryIds: [] });
        basketId ||= `lost:${i.id}`;
        if (!rebuilt.has(basketId)) questions.push({ kind: 'deleted_debt', ids: [basketId, i.id], words: `The debt "${name}" was deleted, but a repayment of it is still here.`, unless: 'It comes back as a closed debt.', needed: false });
      }
    } else if (i.investmentId && baskets.has(i.investmentId)) basketId = i.investmentId;
    else if (i.plannedDebtId && baskets.has(i.plannedDebtId)) basketId = i.plannedDebtId;
    let b = baskets.get(basketId);
    if (!b) {
      questions.push({ kind: 'no_place', ids: [i.id], words: `"${i.name}" is in a basket that no longer exists.`, unless: 'It comes across in a basket of its own, archived.', needed: false });
      b = makeBasket({ id: `found:${i.id}`, type: 'spending', name: i.name, currency: home, visibility: 'archived' }, stamp);
      basketAdd(b);
      basketId = b.id;
    }
    if (b.type === 'spending' && i.itemKind === 'set_aside') {
      // Money set aside with a target is a goal of its own.
      b = makeBasket({ id: `goal:${i.id}`, type: 'savings', name: i.name, currency: i.currency ?? b.currency, visibility: b.visibility, insideId: b.insideId ? null : b.id, target: i.targetAmount ? { amount: i.targetAmount, by: day(i.targetDate) } : null, savings: { how: 'regular', floor: null, share: null } }, stamp);
      basketAdd(b);
      basketId = b.id;
    }
    const line = incomeLine.get(i.id);
    const direction: Direction = i.plannedDebtId && b.type === 'debt' ? 'in' : b.type === 'investment' ? 'out' : DIRECTION[b.type];
    const archived = Boolean(g?.archived) && !repayment;
    const s = scheduleFrom(i, repayment ? null : g, zone, archived ? (monthsPaid.get(i.id) ?? '0001-01') : null);
    if (s.unknown) questions.push({ kind: 'no_place', ids: [i.id], words: `"${i.name}" repeats in a way the ledger has no word for (${s.unknown}).`, unless: 'It comes across as one time. Set how often it repeats afterwards.', needed: false });
    const baseFunding = i.funding ?? (i.fundingLineId ? [{ lineId: i.fundingLineId, amount: null }] : g?.fundingLineId && direction !== 'in' ? [{ lineId: g.fundingLineId, amount: null }] : null);
    const paidBy: Item['paidBy'] = [];
    if (PAYS.includes(direction)) {
      if (baseFunding) paidBy.push({ from: ALWAYS, by: paidBys(baseFunding) });
      else if (i.fundedByGoalId && baskets.has(i.fundedByGoalId)) paidBy.push({ from: ALWAYS, by: [{ itemId: `goal!${i.fundedByGoalId}`, amount: null }] });
      for (const [m, c] of Object.entries(i.changesFrom ?? {}).sort(([a], [z]) => (a < z ? -1 : 1))) {
        if (c.funding === undefined) continue;
        if (!paidBy.length) paidBy.push({ from: ALWAYS, by: [] });
        paidBy.push({ from: `${m}-01`, by: paidBys(c.funding) });
      }
    }
    const walletIn = i.accountId && currencyOf.has(i.accountId) ? i.accountId : null;
    const walletTo = i.toAccountId && currencyOf.has(i.toAccountId) ? i.toAccountId : null;
    itemAdd(
      makeItem(
        {
          id: i.id,
          basketId,
          name: i.name,
          direction,
          description: i.description || null,
          behaviour: kindOf(i, b.name, direction, !archived && !repayment && i.visibility !== 'deleted' && !i.retiredAfter),
          spendDays: null,
          amounts: amountsFrom(i.amount, i.changesFrom),
          currency: i.currency && i.currency !== b.currency ? i.currency : null,
          repeat: s.repeat ?? [],
          dueDate: s.dueDate,
          categoryId: i.categoryId && old.categories.some((c) => c.id === i.categoryId) ? i.categoryId : null,
          fromWalletId: direction === 'in' ? null : walletIn,
          toWalletId: direction === 'in' ? walletIn : walletTo,
          fee: i.charges || null,
          paidBy,
          incomeKind: direction === 'in' && b.type === 'income' ? (line?.kind === 'salary' || line?.kind === 'business' || line?.kind === 'freelance' ? line.kind : 'other') : null,
          certainty: direction === 'in' && i.confidence ? { is: i.confidence === 'Confirmed' ? 'confirmed' : 'expected', percent: null } : null,
          visibility: i.visibility === 'deleted' ? 'deleted' : i.visibility === 'archived' || i.status === 'dropped' ? 'archived' : 'visible',
          priority: i.priority ?? null,
          necessity: i.necessity === 'MustHave' || i.savingsMode === 'absolute' ? 'must' : i.necessity ? 'nice' : null,
          order: i.rank ?? 0,
          neededBy: day(i.neededBy),
          checklist: (i.subItems ?? []).map((x) => ({ id: x.id, name: x.name, done: Boolean(x.completed), ...(x.amount ? { amount: x.amount } : {}) })),
          remind: i.automation?.mode === 'remind' || i.automation?.mode === 'prepare',
          notes: i.notes || null,
          createdAt: i.createdAt ?? ctx.now,
          updatedAt: i.updatedAt ?? ctx.now,
        },
        stamp,
      ),
    );
    // A planned repayment is one line of many. Only the loan's own line is the debt's.
    if (b.type === 'debt' && direction === 'in') sideId.set(`${basketId}:in`, i.id);
    if (b.type === 'investment' && basketId !== i.goalId) sideId.set(`${basketId}:out`, i.id);
    if (b.type === 'savings' && !sideId.has(`${basketId}:hold`)) sideId.set(`${basketId}:hold`, i.id);

    for (const m of i.excludedMonths ?? []) put(makeChange({ kind: 'skipped', itemId: i.id, from: m }, stamp));
    for (const [m, o] of Object.entries(i.monthOverrides ?? {})) put(makeChange({ kind: 'changed', itemId: i.id, from: m, amount: o.amount, due: day(o.dueDate) }, stamp));
    for (const [m, at] of Object.entries(i.scheduleOverrides ?? {})) put(makeChange({ kind: 'changed', itemId: i.id, from: m, due: day(at) }, stamp));
    for (const [m, f] of Object.entries(i.fundingOverrides ?? {})) put(makeChange({ kind: 'changed', itemId: i.id, from: m, paidBy: paidBys(f) }, stamp));
    for (const [m, c] of Object.entries(i.closedFor ?? {})) put(makeChange({ kind: 'closed', itemId: i.id, from: m, createdAt: c.closedAt ?? ctx.now }, stamp));
    for (const [m, j] of Object.entries(i.monthJustifications ?? {})) put(makeChange({ kind: 'overspend_explained', itemId: i.id, from: m, reason: String((j as { reason?: string }).reason ?? ''), amount: (j as { amount?: number }).amount ?? null, note: (j as { note?: string }).note || null }, stamp));
    for (const p of i.postponeHistory ?? []) past(`items/${i.id}`, 'edited', p.at, { report: { postponed: { from: day(p.fromDate), to: day(p.toDate), reason: p.reason } } });
  }
  if (dropped.length) note(`${dropped.length} old ${dropped.length === 1 ? 'copy' : 'copies'} of debt repayments that nothing plans any more ${dropped.length === 1 ? 'is' : 'are'} left behind. The debts plan their own.`);

  // Income kept outside baskets, and a second copy of some that are in one.
  for (const l of old.incomeLines) {
    const i = items.get(l.id);
    // Its basket is archived, but the income is not: the income list goes on planning it, so it goes on by itself.
    const alone = !answers.returnsLine?.some((x) => x.lineId === l.id) && !l.archived && l.visibility !== 'deleted' && baskets.get(i?.basketId ?? l.legacyBucketId ?? '')?.visibility === 'archived';
    if (i && !alone) {
      const stale = old.items.find((x) => x.id === l.id)!;
      if (!l.archived && l.visibility !== 'deleted' && i.visibility === 'visible' && Math.abs(stale.amount - l.amount) > 0.5) questions.push({ kind: 'income_twice', ids: [l.id], words: `"${l.name}" is kept twice, with different amounts: ${money(stale.amount)} in its basket and ${money(l.amount)} in the income list.`, unless: 'The basket is right.', needed: false });
      continue;
    }
    if (alone) note(`"${l.name}" is in an archived basket, but the income itself is not archived. It goes on, in Other income.`);
    const returns = answers.returnsLine?.find((r) => r.lineId === l.id && baskets.has(r.investmentId));
    const at = l.legacyBucketId ? baskets.get(l.legacyBucketId) : null;
    const into = returns?.investmentId ?? (at?.type === 'income' && !alone ? at.id : OTHER_INCOME);
    if (into === OTHER_INCOME && !baskets.has(OTHER_INCOME)) basketAdd(makeBasket({ id: OTHER_INCOME, type: 'income', name: 'Other income', currency: home }, stamp));
    const expected = day(l.expectedOn) ?? `${monthOf(day(l.createdAt) ?? today)}-01`;
    const trickle = l.mode === 'trickle';
    const once = (l.cadence ?? '').toLowerCase() === 'once';
    const gone = l.archived || l.visibility === 'deleted';
    const last = gone ? monthsPaid.get(l.id) : null;
    const until = gone ? lastDay(last ?? '0001-01') : null;
    const every = ({ weekly: 'week', daily: 'day', quarterly: 'quarter', yearly: 'year' } as const)[(l.cadence ?? '').toLowerCase() as 'weekly'] ?? 'month';
    itemAdd(
      makeItem(
        {
          id: l.id,
          basketId: into,
          name: l.name,
          direction: 'in',
          behaviour: [{ from: ALWAYS, is: trickle ? 'bit_by_bit' : 'at_once' }],
          amounts: amountsFrom(l.amount, l.changesFrom as Record<string, { amount?: number }> | null),
          currency: l.currency && l.currency !== baskets.get(into)!.currency ? l.currency : null,
          repeat: once || returns ? [] : [{ from: expected, every, days: every === 'week' || every === 'day' ? [] : [Number(expected.slice(8))], until }],
          dueDate: once ? expected : null,
          toWalletId: currencyOf.has(l.walletId) ? l.walletId : null,
          incomeKind: l.kind === 'salary' || l.kind === 'business' || l.kind === 'freelance' ? l.kind : 'other',
          certainty: l.forecast ? { is: 'forecast', percent: { confirmed: 100, likely: 70, uncertain: 30 }[l.forecast.confidence as 'likely'] ?? null } : null,
          visibility: l.visibility === 'deleted' ? 'deleted' : l.archived ? 'archived' : 'visible',
          createdAt: l.createdAt ?? ctx.now,
          updatedAt: l.updatedAt ?? ctx.now,
        },
        stamp,
      ),
    );
    if (returns) {
      sideId.set(`${into}:in`, l.id);
      items.get(l.id)!.visibility = 'visible';
    }
    for (const [m, o] of Object.entries((l.monthOverrides as Record<string, { amount: number; dueDate?: Dated }> | null) ?? {})) put(makeChange({ kind: 'changed', itemId: l.id, from: m, amount: o.amount, due: day(o.dueDate) }, stamp));
  }

  // Debts: the loan itself, and what is planned to be repaid.
  for (const d of old.debts) {
    const owed = (d.direction ?? 'owe') === 'owed';
    const loan = items.get(side(d.id, owed ? 'out' : 'in'))!;
    // Only a loan still expected has a day to wait for. One that came in is its entries.
    const expected = d.status === 'planned';
    if (expected) Object.assign(loan, { amounts: [{ from: ALWAYS, amount: d.expectedAmount ?? d.principalAmount }], dueDate: loan.dueDate ?? day(d.expectedDate) ?? day(d.startDate) });
    const w = d.expectedWalletId ?? d.accountId;
    if (w && currencyOf.has(w)) loan[owed ? 'fromWalletId' : 'toWalletId'] ??= w;

    const lines = [...planned.values()].filter((p) => p.debt.id === d.id).map((p) => p.line);
    for (const l of lines.filter((x) => x.scheduledRepaymentId)) {
      const due = day(l.dueDate)!;
      const from = l.accountId && currencyOf.has(l.accountId) ? l.accountId : null;
      const at = items.get(l.id);
      const everything = d.paymentPlan.scheduled?.find((s) => s.id === l.scheduledRepaymentId)?.amountMode === 'everything';
      if (everything) note(`${d.name}: "everything left" on ${due} comes across as ${money(l.amount)}, what is left today.`);
      if (at) Object.assign(at, { amounts: [{ from: ALWAYS, amount: l.amount }], dueDate: due, fromWalletId: from ?? at.fromWalletId });
      else itemAdd(makeItem({ id: l.id, basketId: d.id, name: l.name, direction: owed ? 'in' : 'out', amounts: [{ from: ALWAYS, amount: l.amount }], repeat: [], dueDate: due, fromWalletId: owed ? null : from, toWalletId: owed ? from : null, categoryId: null, description: l.description || null }, stamp));
    }
    const plan = d.paymentPlan.type === 'recurring' ? d.paymentPlan.recurring : null;
    const run = lines.filter((x) => !x.scheduledRepaymentId);
    if (plan?.isActive && run.length) {
      const every = ({ weekly: 'week', biweekly: 'two_weeks', monthly: 'month', yearly: 'year' } as const)[plan.interval];
      const first = day(run[0].dueDate)!;
      const end = day(run[run.length - 1].dueDate)!;
      const id = `${d.id}:plan`;
      itemAdd(makeItem({ id, basketId: d.id, name: `${d.name}, every ${{ week: 'week', two_weeks: 'two weeks', month: 'month', year: 'year' }[every]}`, direction: owed ? 'in' : 'out', amounts: [{ from: ALWAYS, amount: plan.amount }], repeat: [{ from: first, every, days: byMonth(every) ? [Number(day(plan.nextPaymentDate)!.slice(8))] : [], until: byMonth(every) ? lastDay(monthOf(end)) : end }], fromWalletId: run[0].accountId && currencyOf.has(run[0].accountId) ? run[0].accountId : null }, stamp));
      for (const l of [run[0], run[run.length - 1]]) {
        const due = day(l.dueDate)!;
        // The last payment is only what is left.
        if (Math.abs(l.amount - plan.amount) > 0.5) put(makeChange({ kind: 'changed', itemId: id, from: byMonth(every) ? monthOf(due) : due, amount: l.amount, due }, stamp));
      }
    }
  }

  // Investments: what should come back, and money put in on a schedule.
  for (const v of old.investments) {
    const ends = [day(v.endDate), day(v.capitalBackOn)].filter((x): x is Day => Boolean(x)).sort()[0] ?? null;
    const repeatOf = (every: NonNullable<typeof v.plan>['every'], first: Dated, from: Dated) => {
      const start = [day(first)!, from ? day(from)! : ''].sort()[1];
      return [{ from: start, every, days: every === 'month' || every === 'year' ? [Number(day(first)!.slice(8))] : [], until: ends }];
    };
    if (v.plan) {
      const line = items.get(side(v.id, 'in'))!;
      const putIn = (v.opening?.putIn ?? 0) + old.transactions.filter((t) => t.linkedInvestmentId === v.id && (t.investmentPart === 'put_in' || t.investmentPart === 'reinvested') && !t.excluded).reduce((n, t) => n + t.amount, 0);
      line.amounts = [{ from: ALWAYS, amount: v.plan.mode === 'fixed' ? v.plan.value : round((putIn * v.plan.value) / 100) }];
      line.repeat = repeatOf(v.plan.every, v.plan.first, v.plan.from);
      line.behaviour = [{ from: ALWAYS, is: 'at_once' }];
      line.toWalletId = v.plan.walletId && currencyOf.has(v.plan.walletId) ? v.plan.walletId : line.toWalletId;
      line.dueDate = null;
      if (v.plan.mode === 'percent') note(`${v.name}: ${v.plan.value}% of what was put in comes across as ${money(line.amounts[0].amount)} each time.`);
    }
    if (v.putPlan) {
      const line = items.get(side(v.id, 'out'))!;
      line.amounts = v.putPlan.amounts.map((a, n) => ({ from: n ? a.from : ALWAYS, amount: a.amount }));
      line.repeat = repeatOf(v.putPlan.every, v.putPlan.first, null);
      line.dueDate = null;
      line.fromWalletId = v.putPlan.walletId && currencyOf.has(v.putPlan.walletId) ? v.putPlan.walletId : line.fromWalletId;
    }
    const mark = (which: 'in' | 'out', kind: 'missed' | 'before_dredda', from: Period, to: Period = from, words: string | null = null) => put(makeChange({ kind, itemId: side(v.id, which), from, to, note: words }, stamp));
    if (answers.missedReturns?.[v.id]?.length) because(`open:${v.id}`, `You said ${answers.missedReturns[v.id].length} of them were never paid, so they are marked as missed.`);
    for (const d of [...(v.missed ?? []), ...(answers.missedReturns?.[v.id] ?? [])]) mark('in', 'missed', d);
    for (const p of v.periods ?? []) mark(p.side === 'put' ? 'out' : 'in', p.kind, p.from, p.to, p.note || null);
  }

  for (const g of old.savingsGoals) {
    const line = items.get(side(g.legacyBucketId && baskets.has(g.legacyBucketId) ? g.legacyBucketId : g.id, 'hold'))!;
    line.toWalletId ??= currencyOf.has(g.walletId) ? g.walletId : null;
    line.paidBy = [{ from: ALWAYS, by: paidBys((g.sources ?? []) as { lineId?: string; amount?: number }[]) }];
    if (g.alreadySaved && currencyOf.has(g.walletId)) entryAdd(makeEntry({ id: `saved:${g.id}`, type: 'set_aside', day: day(g.createdAt) ?? today, amount: g.alreadySaved, fromWalletId: g.walletId, toWalletId: g.walletId, forItemId: line.id, description: 'Already saved' }, stamp));
  }

  // Entries link to lines, so every basket has at least one.
  const hasLine = new Set([...items.values()].map((i) => i.basketId));
  for (const b of baskets.values()) {
    if (hasLine.has(b.id) || b.type === 'debt' || b.type === 'investment') continue;
    itemAdd(makeItem({ id: `line:${b.id}`, basketId: b.id, name: b.name, direction: DIRECTION[b.type], repeat: [], createdAt: b.createdAt, updatedAt: b.updatedAt }, stamp));
    if (b.type === 'savings') sideId.set(`${b.id}:hold`, `line:${b.id}`);
  }
  for (const i of items.values()) for (const p of i.paidBy) for (const x of p.by) if (x.itemId.startsWith('goal!')) x.itemId = side(x.itemId.slice(5), 'hold');

  for (const t of old.templates) {
    const at = t.basketItemId ? items.get(t.basketItemId) : null;
    if (at) {
      at.isTemplate = true;
      continue;
    }
    if (!baskets.has(QUICK_ENTRIES)) basketAdd(makeBasket({ id: QUICK_ENTRIES, type: 'spending', name: 'Quick entries', currency: home, visibility: 'archived' }, stamp));
    const income = t.type === 'income';
    itemAdd(makeItem({ id: t.id, basketId: QUICK_ENTRIES, name: t.name, direction: 'out', description: t.description || null, amounts: t.amount == null ? [] : [{ from: ALWAYS, amount: t.amount }], repeat: [], categoryId: t.categoryId || null, fromWalletId: income ? null : t.accountId, toWalletId: income ? t.accountId : t.toAccountId, fee: t.charges || null, isTemplate: true, remind: Boolean(t.remind), visibility: t.archived ? 'archived' : 'visible', createdAt: t.createdAt ?? ctx.now, updatedAt: t.updatedAt ?? ctx.now }, stamp));
  }

  // ---- 4. Entries

  const repaid = new Map(old.repayments.filter((r) => r.transactionId).map((r) => [r.transactionId!, r]));
  const putLine = (v: string, t: OldRecords['transactions'][number]) => (t.bucketItem && items.has(t.bucketItem.itemId) && items.get(t.bucketItem.itemId)!.direction === 'out' ? t.bucketItem.itemId : side(v, 'out'));
  // The planned repayment each recorded one answered.
  const answered = new Map<string, string>();
  for (const d of old.debts) for (const s of d.paymentPlan.scheduled ?? []) {
    const line = s.itemId ?? lineIdOf(d.id, s.id);
    const paid = s.repaymentId ? old.repayments.find((r) => r.id === s.repaymentId) : null;
    if (paid && items.has(line)) answered.set(paid.transactionId ?? paid.id, line);
  }
  const batch = (t: { backfillBatchId?: string | null }) => t.backfillBatchId ?? null;
  const explained = new Map<string, { wallet: string; day: Day; amount: number; entryId: string | null }[]>();
  const explains = (wallet: string, x: { day: Day; amount: number; entryId: string | null }) => explained.set(wallet, [...(explained.get(wallet) ?? []), { wallet, ...x }]);
  const covers = new Map(old.investments.flatMap((v) => (v.covers ?? []).map((c) => [c.entryId, c.days] as const)));
  const pairs = new Map(old.transactions.filter((t) => t.pairedTransferId).map((t) => [t.pairedTransferId!, t.id]));

  for (const t of old.transactions) {
    const coming = t.direction === 'Inflow';
    const on = day(t.date)!;
    const month = t.forMonth || t.month || monthOf(on);
    let wallet = t.accountId;
    if (wallet === UNACCOUNTED) {
      const said = answers.walletOf?.[t.id];
      if (!said) questions.push({ kind: 'wallet_unknown', ids: [t.id], words: `${on}: "${t.description}" (${money(t.amount)}) was paid from Unaccounted money. Which wallet was it?`, unless: 'The move cannot finish without an answer.', needed: true });
      wallet = said ?? real[0]?.id ?? '';
      explains(wallet, { day: on, amount: coming ? -t.amount : t.amount, entryId: t.id });
    }
    let source: string | null = null;
    let target: string | null = null;
    let periods: Period[] = [];
    const item = t.bucketItem && items.has(t.bucketItem.itemId) ? t.bucketItem.itemId : null;
    const lineId = t.incomeLineId && items.has(t.incomeLineId) ? t.incomeLineId : null;
    const v = t.linkedInvestmentId && baskets.has(t.linkedInvestmentId) ? t.linkedInvestmentId : null;
    const d = t.linkedDebtId && baskets.has(t.linkedDebtId) ? t.linkedDebtId : null;
    if (coming) {
      source = v ? side(v, 'in') : d ? side(d, 'in') : (item ?? lineId);
      if (v && t.investmentDue) periods = [t.investmentDue];
      if (source !== (item ?? lineId) && item) because(`line:${item}`, 'Its entries are returns of the investment now.');
      if (d && source && source !== item && old.items.some((i) => i.id === source)) because(`line:${source}`, 'The loan came in, and it is linked to this line now.');
      // Money back on something bought.
      if (source && items.get(source)!.direction !== 'in') [source, target] = [null, source];
    } else {
      const planned = d ? answered.get(t.id) : undefined;
      if (planned && planned !== item) because(`line:${planned}`, 'The repayment is linked to the planned one it answered now.');
      target = v ? putLine(v, t) : item && (!d || items.get(item)!.basketId === d) ? item : d ? (planned ?? side(d, 'out')) : item;
      if (d && item && target !== item) because(`line:${item}`, 'Some of its payments repay a debt, so they count on the debt now.');
      const from = t.fundingLineId ? lineOf({ lineId: t.fundingLineId })?.itemId : null;
      if (from && items.has(from)) source = from;
      else if (t.fundingLineId) note(`${on}: "${t.description}" says it was paid from an income that no longer exists. The entry stays, without it.`);
      if (target && items.get(target)!.direction === 'in') [source, target] = [target, null];
    }
    if ((t.bucketItem && !item) || (t.linkedDebtId && !d) || (t.linkedInvestmentId && !v)) questions.push({ kind: 'no_place', ids: [t.id], words: `${on}: "${t.description}" (${money(t.amount)}) is linked to something that no longer exists.`, unless: 'It comes across without the link.', needed: false });
    const r = repaid.get(t.id);
    if (r && Math.abs(r.amount - t.amount) > 0.005) questions.push({ kind: 'loan_amount', ids: [t.id, r.id], words: `${on}: the repayment "${t.description}" is ${money(t.amount)} in Transactions and ${money(r.amount)} on the debt.`, unless: `${money(t.amount)}, what left the wallet.`, needed: true });
    if (r) report.became[`repayments/${r.id}`] = t.id;
    const words = r?.notes && !t.description?.includes(r.notes) ? [t.description, r.notes].filter(Boolean).join('. ') : (t.description ?? '');
    entryAdd(
      makeEntry(
        {
          id: t.id,
          type: t.isFrozenSavings ? 'set_aside' : coming ? 'in' : 'out',
          day: on,
          month,
          at: t.occurredAt ?? t.date,
          amount: t.amount,
          fromWalletId: coming && !t.isFrozenSavings ? null : wallet,
          toWalletId: coming || t.isFrozenSavings ? wallet : null,
          forItemId: target,
          sourceItemId: source,
          sourcePeriods: periods,
          sourceHow: source && !coming ? (t.fundingSource === 'user' ? 'chosen' : (t.fundingSource ?? 'item')) : null,
          refund: coming && Boolean(target) && items.get(target!)!.direction === 'out',
          categoryId: t.categoryId ?? null,
          description: words,
          unplannedWhy: !coming && !target && t.emergency ? 'emergency' : null,
          incomeKind: coming && !source && !target ? (t.incomeSubtype === 'other' ? 'other' : 'earned') : null,
          interest: r?.toInterest && !baskets.get(d ?? '')?.debt?.interest ? r.toInterest : null,
          rateToBase: t.rateToBase ?? null,
          rateSource: t.rateSource === 'exchange' ? 'own' : (t.rateSource ?? null),
          batchId: batch(t),
          importId: t.importId ?? null,
          status: t.excluded ? 'deleted' : 'active',
          createdBy: t.createdBy || ctx.uid,
          createdAt: t.loggedAt ?? t.createdAt ?? t.date,
          updatedAt: t.updatedAt ?? t.loggedAt ?? t.createdAt ?? t.date,
        },
        stamp,
      ),
    );
    if (t.excluded) past(`entries/${t.id}`, 'deleted', t.excludedAt, { report: { reason: t.excludedReason ?? '' } });
  }

  const swaps = new Map(old.exchanges.filter((x) => x.transferId).map((x) => [x.transferId!, x]));
  for (const t of old.transfers) {
    const on = day(t.date)!;
    if (t.fromAccountId === UNACCOUNTED || t.toAccountId === UNACCOUNTED) {
      // Not money moving: it says how much of a wallet's missing money was explained.
      const into = t.fromAccountId === UNACCOUNTED;
      const w = into ? t.toAccountId : t.fromAccountId;
      if (w !== UNACCOUNTED) explains(w, { day: on, amount: into ? t.amount : -t.amount, entryId: pairs.get(t.id) ?? null });
      report.became[`transfers/${t.id}`] = 'unexplained money';
      continue;
    }
    const swap = swaps.get(t.id);
    const item = t.bucketItem && items.has(t.bucketItem.itemId) ? t.bucketItem.itemId : t.goalId && baskets.has(t.goalId) ? side(t.goalId, 'hold') : null;
    const from = t.debtId && baskets.has(t.debtId) ? side(t.debtId, 'in') : t.fundingLineId ? (lineOf({ lineId: t.fundingLineId })?.itemId ?? null) : null;
    const fits = item && ['hold', 'move'].includes(items.get(item)!.direction) ? item : null;
    entryAdd(
      makeEntry(
        {
          id: t.id,
          type: 'transfer',
          day: on,
          month: t.forMonth || monthOf(on),
          at: t.occurredAt ?? t.date,
          fromWalletId: t.fromAccountId,
          toWalletId: t.toAccountId,
          amount: t.amount,
          // The old app added the same figure to both wallets when it had only one.
          toAmount: t.toAmount ?? swap?.toAmount ?? (answers.settle && currencyOf.get(t.fromAccountId) !== currencyOf.get(t.toAccountId) ? t.amount : null),
          fee: t.charges ?? 0,
          forItemId: fits,
          sourceItemId: from && items.has(from) ? from : null,
          sourceHow: from ? (t.fundingSource === 'user' ? 'chosen' : (t.fundingSource ?? 'item')) : null,
          description: [t.description, t.notes].filter(Boolean).join('. '),
          rateToBase: t.rateToBase ?? null,
          rateSource: t.rateSource === 'exchange' ? 'own' : (t.rateSource ?? null),
          batchId: batch(t),
          createdBy: t.createdBy || ctx.uid,
          createdAt: t.loggedAt ?? t.createdAt ?? t.date,
          updatedAt: (t as { updatedAt?: Timestamp }).updatedAt ?? t.loggedAt ?? t.createdAt ?? t.date,
        },
        stamp,
      ),
    );
  }
  for (const r of old.repayments) {
    if (r.transactionId && entries.has(r.transactionId)) continue;
    const owed = baskets.get(r.debtId)?.debt?.direction === 'owed';
    const line = answered.get(r.id) ?? side(r.debtId, owed ? 'in' : 'out');
    entryAdd(makeEntry({ id: r.id, type: 'off_book', day: day(r.date)!, at: r.date, amount: r.amount, [owed ? 'sourceItemId' : 'forItemId']: line, reason: 'outside_dredda', description: r.notes || 'Repayment', interest: r.toInterest || null, createdAt: r.createdAt ?? r.date }, stamp));
  }

  // ---- 5. Loans and lending

  const live = () => [...entries.values()].filter((e) => e.status === 'active');
  const inBasket = (itemId: string | null, basketId: string) => Boolean(itemId && items.get(itemId)?.basketId === basketId);
  const relink = (id: string, patch: Partial<Entry>, words: string) => {
    const e = entries.get(id);
    if (!e) throw new Error(`An answer names an entry that is not here: ${id}.`);
    const was = e.type === 'in' ? e.sourceItemId : e.forItemId;
    if (was && was !== (e.type === 'in' ? patch.sourceItemId : patch.forItemId)) because(`line:${was}`, words);
    Object.assign(e, patch, { incomeKind: null, unplannedWhy: null });
  };

  for (const r of rebuilt.values()) {
    const owed = r.direction === 'owed';
    for (const id of r.moneyInEntryIds) relink(id, { [owed ? 'forItemId' : 'sourceItemId']: side(r.newId, owed ? 'out' : 'in') }, `It belongs to the debt "${r.name}" now.`);
    for (const id of r.repaymentEntryIds) {
      const e = entries.get(id);
      const at = owed ? e?.sourceItemId : e?.forItemId;
      if (!inBasket(at ?? null, r.newId)) relink(id, { [owed ? 'sourceItemId' : 'forItemId']: side(r.newId, owed ? 'in' : 'out') }, `It belongs to the debt "${r.name}" now.`);
    }
    if (r.startsOffBook) entryAdd(makeEntry({ id: `start:${r.newId}`, type: 'off_book', day: baskets.get(r.newId)!.startsOn ?? today, amount: r.startsOffBook, [owed ? 'forItemId' : 'sourceItemId']: side(r.newId, owed ? 'out' : 'in'), reason: 'already_owed', description: 'Already owed before Dredda' }, stamp));
    if (r.interest) spread(r.newId, r.interest);
  }

  /** What was taken on top of a repayment is its fee. The wallet gives the same in all. */
  function charge(basketId: string, extra: number) {
    const e = live().filter((x) => x.type === 'out' && inBasket(x.forItemId, basketId) && x.amount > extra).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
    if (!e) return spread(basketId, extra);
    e.amount = round(e.amount - extra);
    e.fee = round(e.fee + extra);
    for (const key of [`month:${monthOf(e.day)}:out`, `month:${monthOf(e.day)}:fees`, `line:${e.forItemId}`]) because(key, `${money(extra)} of the repayment "${e.description}" was charges.`);
  }

  /** Interest goes on the last payments, latest first. */
  function spread(basketId: string, interest: number) {
    const owed = baskets.get(basketId)!.debt!.direction === 'owed';
    let left = interest;
    for (const e of live().filter((x) => (owed ? x.type === 'in' && inBasket(x.sourceItemId, basketId) : x.type === 'out' && inBasket(x.forItemId, basketId))).sort((a, b) => (a.day < b.day ? 1 : -1))) {
      const part = Math.min(left, e.amount - (e.interest ?? 0));
      e.interest = round((e.interest ?? 0) + part);
      left = round(left - part);
      if (left <= 0) return;
    }
  }

  for (const j of answers.joinLoans ?? []) for (const id of j.entryIds) relink(id, { sourceItemId: side(j.debtId, 'in') }, 'It is a loan now, not income.');

  for (const m of answers.moneyLent ?? []) {
    const first = m.lentEntryIds.map((id) => entries.get(id)?.day ?? today).sort()[0];
    basketAdd(makeBasket({ id: m.newId, type: 'debt', name: m.name, currency: home, ...(m.open ? {} : { status: 'closed' as const, visibility: 'archived' as const }), startsOn: first, debt: { direction: 'owed', toYourself: false, with: m.name, interest: null, priority: null, confidence: null } }, stamp));
    for (const id of m.lentEntryIds) relink(id, { forItemId: side(m.newId, 'out') }, `The money lent to ${m.name} is not spending, so it left this line.`);
    for (const id of m.paidBackEntryIds ?? []) relink(id, { sourceItemId: side(m.newId, 'in') }, `${m.name} paid you back. It is not income.`);
    if (m.paidBack) {
      entryAdd(makeEntry({ id: `back:${m.newId}`, type: 'in', day: m.paidBack.day, amount: m.paidBack.amount, toWalletId: m.paidBack.walletId, sourceItemId: side(m.newId, 'in'), description: `Paid back: ${m.name}` }, stamp));
      // The wallet was counted after it came in, so the money is there already.
      explains(m.paidBack.walletId, { day: m.paidBack.day, amount: -m.paidBack.amount, entryId: `back:${m.newId}` });
      because(`month:${monthOf(m.paidBack.day)}:in`, `${m.name} paid back ${money(m.paidBack.amount)}, which had no entry.`);
    }
    if (m.cancelled) entryAdd(makeEntry({ id: `off:${m.newId}`, type: 'off_book', day: today, amount: m.cancelled, sourceItemId: side(m.newId, 'in'), reason: 'written_off', description: 'Cancelled' }, stamp));
  }

  // Loans received that were never linked to their debt.
  const lost = new Map<string, Entry[]>();
  for (const t of old.transactions) {
    const e = entries.get(t.id)!;
    if (e.status !== 'active' || e.type !== 'in' || t.incomeSubtype !== 'debt_financing' || items.get(e.sourceItemId ?? '')?.basketId === undefined) {
      if (e.status !== 'active' || e.type !== 'in' || t.incomeSubtype !== 'debt_financing') continue;
    } else if (baskets.get(items.get(e.sourceItemId!)!.basketId)?.type === 'debt') continue;
    const name = nameOf(t.description).toLowerCase();
    const same = old.debts.filter((d) => (d.direction ?? 'owe') === 'owe' && (d.borrowingTransactionId === t.id || d.name.trim().toLowerCase() === name));
    const d = same.length === 1 ? same[0] : null;
    if (d && Math.abs(d.principalAmount - t.amount) <= 0.5) {
      relink(t.id, { sourceItemId: side(d.id, 'in') }, 'It is a loan now, not income.');
      note(`The loan "${d.name}" (${money(t.amount)}, ${e.day}) is joined to its debt.`);
    } else if (d) {
      questions.push({ kind: 'loan_amount', ids: [t.id, d.id], words: `${d.name}: the debt says ${money(d.principalAmount)} was borrowed, but ${money(t.amount)} came in on ${e.day}.`, unless: `The debt is right, and ${money(t.amount)} stays unlinked.`, needed: true });
    } else lost.set(name, [...(lost.get(name) ?? []), e]);
  }
  for (const [name, list] of lost) questions.push({ kind: 'borrowed_no_debt', ids: list.map((e) => e.id), words: `"${list[0].description}" (${money(list.reduce((n, e) => n + e.amount, 0))}) is marked as borrowed, but there is no debt for it${name ? ` called "${nameOf(list[0].description)}"` : ''}.`, unless: 'It would count as income.', needed: true });

  const debtNames = new Set([...baskets.values()].filter((b) => b.type === 'debt').map((b) => b.name.trim().toLowerCase()));
  for (const e of live()) {
    if (e.type !== 'out' || inDebt(e.forItemId)) continue;
    if (/^repayment: /i.test(e.description) && !debtNames.has(nameOf(e.description).toLowerCase())) questions.push({ kind: 'deleted_debt', ids: [e.id], words: `${e.day}: "${e.description}" (${money(e.amount)}) repaid a debt that no longer exists.`, unless: 'It counts as ordinary spending.', needed: false });
    else if (/^(loan to|money lent|lent to)\b/i.test(e.description)) questions.push({ kind: 'money_lent', ids: [e.id], words: `${e.day}: "${e.description}" (${money(e.amount)}) looks like money lent. Do you expect it back?`, unless: 'It counts as ordinary spending.', needed: false });
  }
  function inDebt(itemId: string | null) {
    return itemId ? baskets.get(items.get(itemId)!.basketId)?.type === 'debt' : false;
  }

  // What never touched a wallet: older debts, money the lender kept, write-offs.
  for (const d of old.debts) {
    const owed = (d.direction ?? 'owe') === 'owed';
    const status = d.status ?? 'active';
    if (status === 'planned' || status === 'not_happened') continue;
    const said = answers.joinLoans?.find((j) => j.debtId === d.id);
    const principal = said?.borrowed ?? d.principalAmount;
    const loan = side(d.id, owed ? 'out' : 'in');
    const moved = round(live().filter((e) => (owed ? e.type === 'out' && inBasket(e.forItemId, d.id) : e.type === 'in' && inBasket(e.sourceItemId, d.id))).reduce((n, e) => n + e.amount, 0));
    const gap = round(principal - moved);
    const on = day(d.startDate)!;
    if (gap > 0) entryAdd(makeEntry({ id: `start:${d.id}`, type: 'off_book', day: on, amount: gap, [owed ? 'forItemId' : 'sourceItemId']: loan, reason: moved ? 'kept_by_lender' : 'already_owed', description: moved ? 'Kept by the lender' : 'Already owed' }, stamp));
    if (gap > 0 && moved) note(`${d.name}: ${money(principal)} was borrowed and ${money(moved)} arrived. The ${money(gap)} between them was kept by the lender.`);
    const other = side(d.id, owed ? 'in' : 'out');
    const off = said?.writtenOff ?? 0;
    if (off) entryAdd(makeEntry({ id: `off:${d.id}`, type: 'off_book', day: today, amount: off, [owed ? 'sourceItemId' : 'forItemId']: other, reason: 'written_off', description: 'Written off' }, stamp));
    const paid = () => round(live().filter((e) => (owed ? inBasket(e.sourceItemId, d.id) && e.type !== 'out' : inBasket(e.forItemId, d.id))).reduce((n, e) => n + e.amount - (e.interest ?? 0), 0));
    if (status === 'forgiven' || status === 'cancelled') {
      const rest = round(principal - paid());
      const at = (d as { settledEvent?: { date?: Dated } | null }).settledEvent?.date;
      if (rest > 0) entryAdd(makeEntry({ id: `off:${d.id}:end`, type: 'off_book', day: day(at) ?? today, amount: rest, [owed ? 'sourceItemId' : 'forItemId']: other, reason: 'written_off', description: status === 'forgiven' ? 'Forgiven' : 'Cancelled' }, stamp));
    }
    const extra = round(paid() - principal);
    if (extra > 0 && !d.interest) {
      const said = answers.extraRepaid?.[d.id];
      if (said === 'charges') charge(d.id, extra);
      else if (said !== 'mistake') spread(d.id, extra);
      if (!said) questions.push({ kind: 'extra_repaid', ids: [d.id], words: `${d.name}: ${money(extra)} more was repaid than was borrowed.`, unless: 'The extra is interest.', needed: false });
    }
  }

  // ---- 6. Investments

  for (const v of old.investments) {
    if (v.opening?.putIn) entryAdd(makeEntry({ id: `start:${v.id}`, type: 'off_book', day: day(v.startDate)!, amount: v.opening.putIn, forItemId: side(v.id, 'out'), reason: 'before_dredda', description: 'Put in before Dredda' }, stamp));
    if (v.opening?.returned) entryAdd(makeEntry({ id: `had:${v.id}`, type: 'off_book', day: day(v.startDate)!, amount: v.opening.returned, sourceItemId: side(v.id, 'in'), reason: 'before_dredda', description: 'Returns before Dredda' }, stamp));
    // A day said to be paid already gets a return of its own, unless a recorded one turns out to be for it.
    const said = new Set(Object.entries(answers.periodsOf ?? {}).flatMap(([id, days]) => (inBasket(entries.get(id)?.sourceItemId ?? null, v.id) ? days : [])));
    let twice = 0;
    for (const q of v.settled ?? []) {
      if (!q.amount) continue;
      if (said.has(q.due)) {
        twice += q.amount;
        continue;
      }
      entryAdd(makeEntry({ id: `had:${v.id}:${q.due}`, type: 'off_book', day: q.due, amount: q.amount, sourceItemId: side(v.id, 'in'), sourcePeriods: [q.due], reason: 'before_dredda', description: 'Already in your wallets' }, stamp));
    }
    if (twice) because(`back:${v.id}`, `${money(twice)} was counted twice: as already in your wallets, and in payments that turn out to be for the same days.`);
    for (const [id, days] of covers) {
      const e = entries.get(id);
      if (e && inBasket(e.sourceItemId, v.id)) e.sourcePeriods = [...new Set([...days, ...e.sourcePeriods])].sort();
      else if (e && inBasket(e.forItemId, v.id)) e.forPeriods = [...new Set([...days, ...e.forPeriods])].sort();
    }
    // Days a larger return covered, which were only marked as paid: put back on the return that paid them.
    const each = v.plan?.mode === 'fixed' ? v.plan.value : 0;
    const bare = (v.settled ?? []).filter((q) => !q.amount).map((q) => q.due).sort();
    if (!each || !bare.length) continue;
    const big = live().filter((e) => e.type === 'in' && inBasket(e.sourceItemId, v.id) && e.amount > each).map((e) => ({ e, due: e.sourcePeriods[0] ?? e.day, room: Math.round(e.amount / each) - 1 }));
    for (const d of bare) {
      const after = big.filter((b) => b.room > 0 && b.due >= d).sort((a, b) => (a.due < b.due ? -1 : 1))[0];
      const before = big.filter((b) => b.room > 0 && b.due < d).sort((a, b) => (a.due > b.due ? -1 : 1))[0];
      const pick = after ?? before;
      if (!pick) {
        questions.push({ kind: 'short_cover', ids: [v.id], words: `${v.name}: ${d} is marked as paid by a larger return, but no return is large enough.`, unless: 'The day shows as not paid.', needed: false });
        continue;
      }
      pick.room -= 1;
      pick.e.sourcePeriods = [...new Set([...pick.e.sourcePeriods, d])].sort();
    }
  }

  for (const v of old.investments) {
    const each = v.plan?.mode === 'fixed' ? v.plan.value : 0;
    for (const e of each ? live() : []) {
      if (e.type !== 'in' || !inBasket(e.sourceItemId, v.id) || answers.periodsOf?.[e.id]) continue;
      const days = Math.floor((e.amount + 0.5) / each);
      if (days > Math.max(1, e.sourcePeriods.length)) questions.push({ kind: 'extra_return', ids: [e.id], words: `${v.name}: ${money(e.amount)} came in on ${e.day}, enough for ${days} days, but it only answers ${Math.max(1, e.sourcePeriods.length)}. Which other days was it for?`, unless: 'The rest counts as extra.', needed: false });
    }
  }
  for (const [id, list] of Object.entries(answers.periodsOf ?? {})) {
    const e = entries.get(id);
    if (!e) throw new Error(`An answer names an entry that is not here: ${id}.`);
    e[e.type === 'in' ? 'sourcePeriods' : 'forPeriods'] = [...list].sort();
  }
  for (const [id, list] of Object.entries(answers.closeMonths ?? {})) for (const m of list) put(makeChange({ kind: 'closed', itemId: id, from: m }, stamp));

  // ---- 7. Savings kept in a wallet

  for (const g of old.baskets) {
    const start = g.savingsPlan?.start;
    if (g.type !== 'Savings' || start?.mode !== 'amount' || !start.value || !currencyOf.has(start.walletId)) continue;
    entryAdd(makeEntry({ id: `saved:${g.id}`, type: 'set_aside', day: day(g.createdAt) ?? today, amount: start.value, fromWalletId: start.walletId, toWalletId: start.walletId, forItemId: side(g.id, 'hold'), description: 'Already set aside' }, stamp));
  }
  for (const a of real) {
    if (!a.lockedAmount) continue;
    const held = round(live().filter((e) => e.type === 'set_aside' && e.toWalletId === a.id).reduce((n, e) => n + e.amount, 0));
    const rest = round(a.lockedAmount - held);
    for (const e of live()) {
      if (e.type !== 'set_aside' || e.forItemId || e.toWalletId !== a.id) continue;
      e.forItemId = keptIn(a.id);
    }
    if (rest > 0) entryAdd(makeEntry({ id: `locked:${a.id}`, type: 'set_aside', day: day(a.updatedAt) ?? today, amount: rest, fromWalletId: a.id, toWalletId: a.id, forItemId: keptIn(a.id), description: 'Kept aside' }, stamp));
  }
  function keptIn(walletId: string): string {
    const id = `kept:${walletId}`;
    if (!baskets.has(id)) basketAdd(makeBasket({ id, type: 'savings', name: `Kept in ${nameOfWallet.get(walletId)}`, currency: currencyOf.get(walletId)! }, stamp));
    return side(id, 'hold');
  }

  // ---- 8. Balance checks and unexplained money

  const clears = (old.accounts.find((a) => a.id === UNACCOUNTED)?.unaccountedClears ?? []).map((c) => c.at.toMillis()).sort((a, b) => a - b);
  const lastClear = answers.acceptCleared === false ? 0 : (clears.at(-1) ?? 0);
  const detailed = old.reconciliations.filter((r) => r.adjustments).sort((a, b) => a.performedAt.toMillis() - b.performedAt.toMillis());
  const firstCheck = detailed[0] ? day(detailed[0].performedAt)! : today;
  const before = old.reconciliations.filter((r) => !r.adjustments).map((r) => day(r.performedAt)!).filter((x) => x < firstCheck).sort().at(-1);
  const cleared = clears.length ? day({ toDate: () => new Date(clears[0]) })! : null;
  /** Up to this day, only what the checks came to for each wallet is known. */
  const early = cleared && cleared < firstCheck ? cleared : (before ?? '');

  for (const a of real) {
    if (a.startingBalance) entryAdd(makeEntry({ id: `open:${a.id}`, type: 'adjustment', day: addDays([...live().map((e) => e.day), today].sort()[0], -1), amount: Math.abs(a.startingBalance), ...(a.startingBalance > 0 ? { toWalletId: a.id } : { fromWalletId: a.id }), reason: 'opening', description: 'Before Dredda' }, stamp));
    const gaps: { id: string; day: Day; amount: number; accepted: boolean; checkId: string | null; was: number }[] = [];
    let rest = a.balanceAdjustments ?? 0;
    for (const r of detailed) {
      const n = r.adjustments![a.id] ?? 0;
      rest -= n;
      if (round(n)) gaps.push({ id: `gap:${r.id}:${a.id}`, day: day(r.performedAt)!, amount: round(n), was: round(n), accepted: r.performedAt.toMillis() < lastClear, checkId: r.id });
    }
    const list = (explained.get(a.id) ?? []).sort((x, y) => (x.day < y.day ? -1 : 1));
    // Before the checks kept each wallet's part, only what is left of them is known.
    const known = list.filter((x) => x.day > early);
    rest = round(rest + list.filter((x) => x.day <= early).reduce((n, x) => n + x.amount, 0));
    if (rest) gaps.unshift({ id: `gap:early:${a.id}`, day: early || addDays(firstCheck, -1), amount: rest, was: rest, accepted: clears.length > 0 && lastClear > 0, checkId: null });
    for (const x of list.filter((y) => y.day <= early)) if (x.entryId && rest) entries.get(x.entryId)!.explainsIds = [`gap:early:${a.id}`];
    for (const x of known) {
      let left = x.amount;
      for (const g of gaps) {
        if (!left || g.accepted || g.day < x.day || Math.sign(g.amount) !== -Math.sign(left)) continue;
        const part = Math.sign(left) * Math.min(Math.abs(left), Math.abs(g.amount));
        g.amount = round(g.amount + part);
        left = round(left - part);
        const e = x.entryId ? entries.get(x.entryId) : null;
        if (e) e.explainsIds = [...e.explainsIds, g.id];
      }
      if (left) gaps.push({ id: `gap:over:${x.entryId ?? x.day}:${a.id}`, day: x.day, amount: left, was: left, accepted: false, checkId: null });
    }
    // Extra and missing money the explanations leave behind on the same wallet cancel out, latest first.
    for (const g of gaps.filter((y) => y.id.startsWith('gap:over:'))) {
      for (const h of gaps) {
        if (h === g || h.accepted || !g.amount || Math.sign(h.amount) !== -Math.sign(g.amount) || !h.id.startsWith('gap:over:')) continue;
        const part = Math.sign(g.amount) * Math.min(Math.abs(g.amount), Math.abs(h.amount));
        g.amount = round(g.amount - part);
        h.amount = round(h.amount + part);
      }
    }
    for (const g of gaps) {
      if (!g.amount && g.was === g.amount) continue;
      const gone = g.amount === 0;
      if (gone && g.id.startsWith('gap:over:')) continue;
      const n = gone ? g.was : g.amount;
      const e = makeEntry({ id: g.id, type: 'adjustment', day: g.day, amount: Math.abs(n), ...(n > 0 ? { toWalletId: a.id } : { fromWalletId: a.id }), reason: g.accepted ? 'accepted' : 'unexplained', checkId: g.checkId, status: gone ? 'deleted' : 'active', description: g.checkId ? 'Found by a balance check' : g.id.startsWith('gap:early:') ? 'Found by earlier balance checks' : 'More was explained than was missing' }, stamp);
      entryAdd(e);
      if (g.was !== g.amount) past(`entries/${g.id}`, 'edited', null, { before: { amount: Math.abs(g.was) }, report: { explained: round(Math.abs(g.was) - (gone ? 0 : Math.abs(g.amount))) } });
    }
  }
  const made = new Set(entries.keys());
  for (const e of entries.values()) e.explainsIds = e.explainsIds.filter((id) => made.has(id));

  const checks = old.reconciliations.map((r) => ({
    id: r.id,
    at: r.performedAt,
    from: day(r.windowFrom),
    to: day(r.windowTo) ?? day(r.performedAt)!,
    wallets: Object.fromEntries(Object.entries(r.reportedBalances ?? {}).filter(([id]) => id !== UNACCOUNTED).map(([id, held]) => [id, { held, dredda: r.ledgerBalancesAtTime?.[id] ?? held }])),
    notes: r.notes || null,
  }));

  // ---- 9. Plans moved and overspending explained

  for (const a of old.allocations) {
    if (answers.undoMoves?.includes(a.id)) for (const x of [a.from, a.to]) if (x?.kind === 'item') because(`plan:${x.itemId}:${x.month}`, `You said the plan of ${money(a.amount)} was moved here by mistake.`);
    // An end that is not written the way the app writes one counts as gone.
    const end = (x: typeof a.from | undefined) => (x?.kind === 'item' && items.has(x.itemId) ? x : null);
    const [from, to] = [end(a.from), end(a.to)];
    if (!from && !to) {
      because('kept:Plans moved', 'A plan moved between lines that no longer exist stays in the backup.');
      questions.push({ kind: 'no_place', ids: [a.id], words: `A plan of ${money(a.amount)} moved in ${a.month} between lines that no longer exist.`, unless: 'It stays in the backup only.', needed: false });
      continue;
    }
    put(makeChange({ id: a.id, kind: 'plan_moved', itemId: from?.itemId ?? null, from: from?.month ?? a.month, toItemId: to?.itemId ?? null, toPeriod: to?.month ?? a.month, amount: a.amount, reason: a.reason, note: a.note || null, entryId: a.transferId && entries.has(a.transferId) ? a.transferId : null, groupId: a.justificationId ?? null, status: a.revertedAt || answers.undoMoves?.includes(a.id) ? 'undone' : 'active', createdAt: a.createdAt ?? ctx.now }, stamp));
  }
  for (const j of old.justifications) {
    for (const x of j.items?.length ? j.items : [{ itemId: j.itemId, amount: j.overspendAmount ?? 0 }]) {
      const itemId = (x as { itemId?: string | null }).itemId ?? null;
      if (itemId && !items.has(itemId)) continue;
      const c = makeChange({ kind: 'overspend_explained', itemId, basketId: itemId ? null : j.bucketId, from: j.month, amount: (x as { amount?: number }).amount ?? j.overspendAmount ?? 0, reason: j.reason, note: j.note || null, groupId: j.id, answers: { awareness: j.awareness, noticedOn: day(j.noticedOn), avoidability: j.avoidability, otherSources: j.externalSources, uncovered: j.uncoveredAmount, followsUp: j.followsUp }, status: j.status === 'reverted' ? 'undone' : 'active', createdAt: j.createdAt ?? ctx.now }, stamp);
      put(c);
    }
  }
  for (const q of old.paymentQueue) {
    const due = day((q as { postponedUntil?: Dated }).postponedUntil);
    const i = items.get(q.itemId);
    if (due && i) put(makeChange({ kind: 'changed', itemId: q.itemId, from: q.month, due }, stamp));
  }

  // ---- 10. Which period each payment answers

  const order = [...entries.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.id < b.id ? -1 : 1));
  const itemList = [...items.values()];
  const taken = new Set(order.flatMap((e) => (e.status === 'active' ? e.sourcePeriods.map((p) => `${e.sourceItemId}:${p}`) : [])));
  let book = bookOf({ ledger: { homeCurrency: home }, wallets, entries: [], baskets: [...baskets.values()], items: itemList, changes: [...changes.values()], months: [] });
  for (const e of order) {
    if (e.status !== 'active' || e.type === 'adjustment') continue;
    const fill = (itemId: string | null, given: Period[]): Period[] => {
      const i = itemId ? items.get(itemId)! : null;
      if (!i || given.length) return given;
      const repeat = scheduleOf(i, baskets.get(i.basketId));
      if (!repeat.length) return [];
      // Today a payment counts in its own month. That is what it answers.
      if (byMonth(repeat[0].every)) return [e.month];
      const near = duesOf(book, i, addDays(e.day, 3)).dues.filter((x) => x.state === 'planned' && Math.abs(Date.parse(x.due!) - Date.parse(e.day)) <= 3 * 86_400_000 && !taken.has(`${i.id}:${x.period}`));
      const pick = near.sort((a, b) => Math.abs(Date.parse(a.due!) - Date.parse(e.day)) - Math.abs(Date.parse(b.due!) - Date.parse(e.day)))[0];
      if (pick) taken.add(`${i.id}:${pick.period}`);
      return pick ? [pick.period!] : [];
    };
    e.forPeriods = fill(e.forItemId, e.forPeriods);
    if (e.type === 'in' || e.type === 'off_book') e.sourcePeriods = e.reason ? e.sourcePeriods : fill(e.sourceItemId, e.sourcePeriods);
    else if (e.sourceItemId) {
      const i = items.get(e.sourceItemId)!;
      const repeat = scheduleOf(i, baskets.get(i.basketId));
      e.sourcePeriods = repeat.length && byMonth(repeat[0].every) ? [e.month] : [];
    }
  }

  // A one-time line that was finished for less than its plan is closed, so nothing calls it late.
  const sofar = bookOf({ ledger: { homeCurrency: home }, wallets, entries: order, baskets: [...baskets.values()], items: itemList, changes: [...changes.values()], months: [] });
  const done = new Set([...old.items.filter((i) => i.completed).map((i) => i.id), ...answered.values()]);
  for (const id of done) {
    const i = items.get(id);
    if (!i || scheduleOf(i, baskets.get(i.basketId)).length) continue;
    const [only] = duesOf(sofar, i, today).dues;
    if (only.state === 'planned' && only.paid < only.plan - 0.5) put(makeChange({ kind: 'closed', itemId: id, from: only.due ? monthOf(i.dueDate!) : '' }, stamp));
  }

  // ---- 11. Balances, and anything the ledger would refuse

  const all = order;
  book = bookOf({ ledger: { homeCurrency: home }, wallets, entries: all, baskets: [...baskets.values()], items: itemList, changes: [...changes.values()], months: [], rateOn: () => 1 });
  const worked = balances(book);
  for (const w of wallets) {
    w.balance = worked.get(w.id)!;
    w.lastEntryId = [...book.active].reverse().find((e) => e.walletIds.includes(w.id) && e.type !== 'set_aside')?.id ?? null;
  }
  for (const e of book.active) {
    const why = refusal(book, e, e);
    // It moved nothing, so it can stay in the history only.
    const idle = e.amount === 0 && !e.fee;
    if (why && idle && answers.settle) {
      e.status = 'deleted';
      questions.push({ kind: 'refused', ids: [e.id], words: `${e.day}: "${e.description}" has an amount of 0.`, unless: 'It is kept in the history only.', needed: false });
    } else if (why) questions.push({ kind: 'refused', ids: [e.id], words: `${e.day}: "${e.description}" (${money(e.amount)}). ${why}`, unless: 'The move cannot finish.', needed: true });
  }
  for (const b of baskets.values()) {
    // A debt with nothing left is done; one with nothing ever in it is not a debt.
    if (b.type === 'debt' && b.status === 'active' && debtFigures(book, b.id, today).left <= 0.005) b.status = 'closed';
  }

  // ---- 12. The small ones

  const months = old.budgetMonths
    .filter((m) => m.reviewedAt || Object.keys((m as { incomeSnoozed?: object }).incomeSnoozed ?? {}).length)
    .map((m): MonthRecord => ({ id: m.id, status: 'open', wallets: null, baskets: null, snoozed: Object.keys((m as { incomeSnoozed?: object }).incomeSnoozed ?? {}), reviewedAt: m.reviewedAt ?? null, closedAt: null }));
  const rates = old.rateHistory.map((r) => ({ id: r.id, rates: r.rates, source: r.source }));
  const latest = old.exchangeRates.map((r) => day(r.updatedAt) ?? '').sort().at(-1);
  if (latest && !rates.some((r) => r.id === latest)) rates.push({ id: latest, rates: Object.fromEntries(old.exchangeRates.map((r) => [r.id, r.rateToBase])), source: 'market' });
  for (const a of old.activity) past(`baskets/${a.debtId}`, 'edited', a.at, { before: ((a as { changes?: unknown }).changes as Record<string, unknown>) ? { changes: (a as { changes?: unknown }).changes } : null, report: { title: a.title, lines: (a as { lines?: unknown }).lines ?? null, kind: a.kind, undoneAt: (a as { undoneAt?: unknown }).undoneAt ?? null } }, a.id);
  for (const m of old.moveResolutions) {
    const { id, at, ...rest } = m;
    past('money-to-move', 'edited', at, { report: { ...rest } }, id);
  }
  for (const m of old.migrations) past('ledger', 'upgraded', m.completedAt, { report: { version: m.version, details: m.report ?? null } }, `migration:${m.id}`);
  past('ledger', 'upgraded', ctx.now, { report: { batchId: ctx.batchId, entries: all.length, baskets: baskets.size, items: items.size } }, `move:${ctx.batchId}`);

  const onboarding = old.settings.onboarding ?? {};
  const ledger: LedgerRecords = {
    ledger: makeLedger({ id: ctx.ledgerId, name: (app.householdName as string) || ctx.name, ownerName: ctx.name, homeCurrency: home, timeZone: zone, cushion: (old.settings.planDraft?.cushion as number) ?? null, status: 'moving', batchId: ctx.batchId }, stamp),
    wallets,
    entries: all,
    baskets: [...baskets.values()],
    items: itemList,
    changes: [...changes.values()],
    categories: old.categories.map((c) => makeCategory({ id: c.id, name: c.name, type: c.transactionType === 'Income' ? 'Income' : c.transactionType === 'Savings' ? 'Savings' : 'Expense', group: (c as { group?: string }).group || null, notes: (c as { notes?: string }).notes || null, visibility: c.archived ? 'archived' : 'visible' }, stamp)),
    checks,
    months,
    rates,
    history,
    person: {
      shownCurrency: (app.displayCurrency as string) || home,
      hideAmounts: Boolean(old.settings.preferences?.hideAmounts),
      firstStart: Object.fromEntries(['tourDoneAt', 'tourSkippedAt', 'categoriesDoneAt', 'checkInSeenAt'].filter((k) => onboarding[k]).map((k) => [k, onboarding[k]])),
      notifications: Object.fromEntries(['muted', 'push', 'email', 'summaryTime', 'snoozedLines'].filter((k) => old.settings.notifications?.[k] !== undefined).map((k) => [k, old.settings.notifications[k]])),
    },
  };
  return { ledger, questions, report };
}
