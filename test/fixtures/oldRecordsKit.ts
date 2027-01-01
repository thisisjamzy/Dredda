// Made-up records in the old shape, for the move's tests: Ama's, with one
// of every awkward thing the move must handle. No real person or figure.
import { Timestamp } from 'firebase/firestore';
import { convert, oldRecords, prove, type MoveAnswers, type OldDoc } from '../../src/core/ledger/move';

/** Noon, so the day is the same wherever the tests run. */
export const at = (day: string, time = '12:00') => Timestamp.fromDate(new Date(`${day}T${time}:00`));
export const NOW = at('2026-12-31');

export class Old {
  docs: OldDoc[] = [];
  add(path: string, data: Record<string, unknown>): this {
    const parts = path.split('/');
    this.docs.push({ path, collection: parts.filter((_, i) => i % 2 === 0).join('/'), id: parts[parts.length - 1], parentId: parts.length > 2 ? parts[parts.length - 3] : null, data });
    return this;
  }
  /** Finds a stored record, to change one thing about it. */
  get(path: string) {
    return this.docs.find((d) => d.path === path)!.data;
  }
  private balances = new Map<string, number>();
  wallet(id: string, start = 0, more: Record<string, unknown> = {}) {
    this.balances.set(id, start);
    return this.add(`accounts/${id}`, { name: id, type: 'Cash', currency: 'XAF', startingBalance: start, currentBalance: start, notes: '', archived: false, ...more });
  }
  move(wallet: string, n: number) {
    const a = this.get(`accounts/${wallet}`);
    a.currentBalance = Math.round(((a.currentBalance as number) + n) * 100) / 100;
  }
  basket(id: string, type: string, more: Record<string, unknown> = {}) {
    return this.add(`goals/${id}`, { name: id, description: '', type, currency: 'XAF', deadline: null, archived: false, cadence: 'Monthly', createdAt: at('2026-09-01'), ...more });
  }
  item(path: string, amount: number, due: string | null, more: Record<string, unknown> = {}) {
    const [goalId, id] = path.split('/');
    return this.add(`goals/${goalId}/lineItems/${id}`, { goalId, name: id, description: '', amount, dueDate: due ? at(due) : null, accountId: 'cash', recurrence: null, completed: false, priority: 'Medium', necessity: 'MustHave', rank: 1, itemKind: 'payment', createdAt: at('2026-09-01'), ...more });
  }
  tx(id: string, direction: 'in' | 'out', day: string, amount: number, more: Record<string, unknown> = {}) {
    const wallet = (more.accountId as string) ?? 'cash';
    if (!more.excluded) this.move(wallet, direction === 'in' ? amount : -amount);
    const link = more.item ? { bucketItem: { bucketId: (more.item as string).split('/')[0], itemId: (more.item as string).split('/')[1], month: day.slice(0, 7) } } : {};
    const rest = { ...more };
    delete rest.item;
    return this.add(`transactions/${id}`, { type: direction === 'in' ? 'Income' : 'Expense', direction: direction === 'in' ? 'Inflow' : 'Outflow', date: at(day), month: day.slice(0, 7), description: id, accountId: wallet, categoryId: null, amount, createdBy: 'ama', createdAt: at(day), ...link, ...rest });
  }
  transfer(id: string, from: string, to: string, day: string, amount: number, more: Record<string, unknown> = {}) {
    this.move(from, -amount - ((more.charges as number) ?? 0));
    this.move(to, (more.toAmount as number) ?? amount);
    return this.add(`transfers/${id}`, { fromAccountId: from, toAccountId: to, date: at(day), amount, kind: 'Wallet to wallet', notes: '', description: id, createdBy: 'ama', createdAt: at(day), ...more });
  }
  debt(id: string, principal: number, left: number, more: Record<string, unknown> = {}) {
    return this.add(`debts/${id}`, { name: id, description: '', debtType: 'cash', currency: 'XAF', lender: '', principalAmount: principal, currentBalance: left, totalRepaid: 0, startDate: at('2026-10-01'), accountId: 'cash', priority: 'medium', paymentPlan: { type: 'none' }, ...more });
  }
  /** A balance check that found `gaps`, as the old app saved one. */
  check(id: string, day: string, gaps: Record<string, number>, detail = true) {
    const held: Record<string, number> = {};
    const said: Record<string, number> = {};
    let total = 0;
    for (const [w, n] of Object.entries(gaps)) {
      const a = this.get(`accounts/${w}`);
      said[w] = a.currentBalance as number;
      this.move(w, n);
      held[w] = a.currentBalance as number;
      a.balanceAdjustments = ((a.balanceAdjustments as number) ?? 0) + n;
      total -= n;
    }
    this.move('unjustified', total);
    return this.add(`reconciliations/${id}`, { uid: 'ama', performedAt: at(day, '18:00'), reportedBalances: held, ledgerBalancesAtTime: said, totalGap: total, notes: '', ...(detail ? { adjustments: { ...gaps, unjustified: total } } : {}) });
  }
  go(answers: MoveAnswers = {}) {
    const old = oldRecords(this.docs);
    const moved = convert(old, answers, { ledgerId: 'l', uid: 'ama', name: 'Ama', now: NOW, batchId: 'b' });
    const find = <T extends { id: string }>(list: T[]) => (id: string) => list.find((x) => x.id === id);
    return { ...moved, proof: prove(old, moved, NOW.toDate()), entry: find(moved.ledger.entries), item: find(moved.ledger.items), basket: find(moved.ledger.baskets), change: find(moved.ledger.changes), wallet: find(moved.ledger.wallets), asked: moved.questions.map((q) => q.kind) };
  }
}

/** A ledger with a wallet or two, settings, and the hidden Unaccounted wallet. */
export const start = () =>
  new Old()
    .add('settings/app', { defaultCurrency: 'XAF', displayCurrency: 'XAF', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, householdName: "Ama's money" })
    .wallet('cash', 500000)
    .wallet('momo', 100000, { type: 'Mobile Money' })
    .wallet('unjustified', 0, { type: 'System', isSystemWallet: true });
