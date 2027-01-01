// Import data: what is already in Dredda for the file's days, adding the
// rows, and undoing an import. Every row is an ordinary entry carrying the
// import's own batch, so the lot can be taken out again. A row with a To
// wallet is a transfer: what was sent, what arrived when the currencies
// differ, and its fee.

import { monthOf } from '@/src/core/ledger';
import { ledgerOpened } from '@/src/core/ledger/client';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { DEFAULT_TIME_ZONE, withTransactionTime } from '@/src/core/viewmodels/transactionTime';
import { newCategoryKey, type ExistingEntry, type ImportRow, type NewCategory } from '../model/csvImport';
import { createCategory } from './categoryWrites';
import { deleteEntries } from './entryWrites';
import { Draft, inCurrency, sideLine, when } from './ledgerDraft';
import { receivedIn } from './budgetWrites';
import { SAMPLE_EXISTING } from './sampleImport';

/** Every expense, income and transfer on the days in the file. */
export async function existingEntries(uid: string | null, days: string[], _timeZone: string = DEFAULT_TIME_ZONE): Promise<ExistingEntry[]> {
  if (!uid) return SAMPLE_EXISTING;
  if (days.length === 0) return [];
  const sorted = [...days].sort();
  const { book } = await ledgerOpened();
  return book.active
    .filter((e) => e.walletIds.length && e.type !== 'adjustment' && e.day >= sorted[0] && e.day <= sorted.at(-1)!)
    .map((e) => ({ importId: e.importId, docId: e.id, day: e.day, amount: e.amount, accountId: (e.type === 'in' ? e.toWalletId : e.fromWalletId)!, ...(e.type === 'transfer' ? { transfer: true } : {}) }));
}

/** The category names chosen on the Check step, created before the rows; the rows naming them get their ID. */
export async function withNewCategories(uid: string, rows: ImportRow[], create: NewCategory[]): Promise<ImportRow[]> {
  const ids = new Map<string, string>();
  for (const c of create) ids.set(newCategoryKey(c), await createCategory(uid, c.name.trim(), c.type, ''));
  return rows.map((r) => (r.newCategory && ids.has(newCategoryKey(r.newCategory)) ? { ...r, categoryId: ids.get(newCategoryKey(r.newCategory))! } : r));
}

/** One save can take this many: each also keeps its wallet and its month right. */
const TOGETHER = 60;
const LIMIT = 16;

function addRow(d: Draft, r: ImportRow, batchId: string, timeZone: string): void {
  const time = withTransactionTime(r.day, r.minutes, new Date(), timeZone);
  const base = { day: r.day, at: when(time.occurredAt).at, amount: r.amount, description: r.note && r.note !== r.name ? `${r.name}, ${r.note}` : r.name, batchId };
  const cur = inCurrency(d, { walletId: r.walletId, itemId: null, amount: r.amount, day: r.day });
  if (r.transfer) {
    d.addEntry({ ...base, ...cur, type: 'transfer', fromWalletId: r.walletId, toWalletId: r.transfer.toWalletId, fee: r.transfer.fee, toAmount: r.transfer.toCurrency ? r.transfer.received : receivedIn(d, r.walletId, r.transfer.toWalletId, r.amount, r.day) });
    return;
  }
  const into = r.direction === 'Inflow';
  // Savings kept in the same wallet need a basket to be kept for.
  if (r.savings && !into) {
    const goal = d.book.baskets.find((b) => b.type === 'savings' && b.visibility === 'visible');
    if (goal) return void d.addEntry({ ...base, ...cur, type: 'set_aside', fromWalletId: r.walletId, toWalletId: r.walletId, forItemId: sideLine(d, goal.id, 'hold'), importId: r.importId });
  }
  d.addEntry({ ...base, ...cur, type: into ? 'in' : 'out', [into ? 'toWalletId' : 'fromWalletId']: r.walletId, categoryId: r.categoryId, importId: r.importId, incomeKind: into ? 'other' : null });
}

/** Adds the rows in date order; returns the batch, so it can be undone. Stops at the first part that fails. */
export async function importRows(_uid: string, rows: ImportRow[], _ctx: CurrencyContext, timeZone: string = DEFAULT_TIME_ZONE, onProgress?: (done: number) => void): Promise<string> {
  const batchId = `import-${crypto.randomUUID()}`;
  let done = 0;
  const parts: ImportRow[][] = [];
  let touched = new Set<string>();
  for (const r of rows) {
    const more = [`w${r.walletId}`, ...(r.transfer ? [`w${r.transfer.toWalletId}`] : []), monthOf(r.day)];
    const last = parts.at(-1);
    if (!last || last.length >= TOGETHER || new Set([...touched, ...more]).size > LIMIT) {
      parts.push([r]);
      touched = new Set(more);
    } else {
      last.push(r);
      for (const m of more) touched.add(m);
    }
  }
  for (const part of parts) {
    try {
      const d = new Draft();
      for (const r of part) addRow(d, r, batchId, timeZone);
      await d.save();
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'it could not be saved.';
      throw Object.assign(new Error(`Stopped at ${part.length > 1 ? `lines ${part[0].line} to ${part.at(-1)!.line}` : `line ${part[0].line}`}: ${reason} ${done} of ${rows.length} rows were added. Undo this import, fix the file and try again.`), { batchId });
    }
    done += part.length;
    onProgress?.(done);
  }
  return batchId;
}

/** Takes every row of the import out again, putting each wallet back. */
export async function undoImport(_uid: string, batchId: string, _ctx?: CurrencyContext): Promise<void> {
  const { book } = await ledgerOpened();
  await deleteEntries(book.active.filter((e) => e.batchId === batchId).map((e) => e.id));
}
