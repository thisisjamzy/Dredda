// Import data: what is already in Dredda for the file's days, adding the
// rows, and undoing an import. Every row goes through Dreda's own create
// (aggregation.ts, unguarded as Dreda's import does: a statement can hold
// two identical rows on purpose), one at a time, sharing one
// backfillBatchId so Dreda's deleteBackfillBatch undoes the lot. A row
// with a To wallet is a transfer: amount sent, amount received when the
// currencies differ, and its fee.

import { getDocs, query, where, Timestamp } from 'firebase/firestore';
import { createTransactionWithAggregationWrite, createTransferWithAggregationWrite, deleteBackfillBatch } from '@/src/core/shared/firestore/aggregation';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { transactionsRef, transfersRef } from '@/src/core/shared/firestore/refs';
import type { FirestoreTransaction, FirestoreTransfer } from '@/src/core/shared/firestore/types';
import { zonedDay } from '@/src/core/shared/import/cells';
import { DEFAULT_TIME_ZONE, withTransactionTime } from '@/src/core/viewmodels/transactionTime';
import { newCategoryKey, type ExistingEntry, type ImportRow, type NewCategory } from '../model/csvImport';
import { createCategory } from './categoryWrites';
import { SAMPLE_EXISTING } from './sampleImport';

/** Every expense, income and transfer from the first to the last day in the file (a day either side, for time zones). */
export async function existingEntries(uid: string | null, days: string[], timeZone: string = DEFAULT_TIME_ZONE): Promise<ExistingEntry[]> {
  if (!uid) return SAMPLE_EXISTING;
  if (days.length === 0) return [];
  const sorted = [...days].sort();
  const from = new Date(`${sorted[0]}T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - 1);
  const to = new Date(`${sorted[sorted.length - 1]}T00:00:00Z`);
  to.setUTCDate(to.getUTCDate() + 2);
  const window = [where('date', '>=', Timestamp.fromDate(from)), where('date', '<', Timestamp.fromDate(to))];
  const [snap, moved] = await Promise.all([getDocs(query(transactionsRef(uid), ...window)), getDocs(query(transfersRef(uid), ...window))]);
  const entries = snap.docs.map((d): ExistingEntry => {
    const t = d.data() as FirestoreTransaction;
    return { importId: t.importId ?? null, docId: d.id, day: zonedDay((t.occurredAt ?? t.date).toDate(), timeZone), amount: t.amount, accountId: t.accountId };
  });
  const transfers = moved.docs.map((d): ExistingEntry => {
    const t = d.data() as FirestoreTransfer;
    return { importId: null, docId: d.id, day: zonedDay((t.occurredAt ?? t.date).toDate(), timeZone), amount: t.amount, accountId: t.fromAccountId, transfer: true };
  });
  return [...entries, ...transfers];
}

/** The category names chosen on the Check step, created before the rows; the rows naming them get their ID. */
export async function withNewCategories(uid: string, rows: ImportRow[], create: NewCategory[]): Promise<ImportRow[]> {
  const ids = new Map<string, string>();
  for (const c of create) ids.set(newCategoryKey(c), await createCategory(uid, c.name.trim(), c.type, ''));
  return rows.map((r) => (r.newCategory && ids.has(newCategoryKey(r.newCategory)) ? { ...r, categoryId: ids.get(newCategoryKey(r.newCategory))! } : r));
}

/** Adds the rows in date order; returns the batch, so it can be undone. Stops at the first row that fails. */
export async function importRows(uid: string, rows: ImportRow[], ctx: CurrencyContext, timeZone: string = DEFAULT_TIME_ZONE, onProgress?: (done: number) => void): Promise<string> {
  const batchId = crypto.randomUUID();
  let done = 0;
  for (const r of rows) {
    const when = withTransactionTime(r.day, r.minutes, new Date(), timeZone);
    try {
      if (r.transfer) {
        await createTransferWithAggregationWrite({
          id: crypto.randomUUID(),
          date: when.date,
          occurredAt: when.occurredAt,
          timeSource: r.minutes === null ? 'recorded' : 'user',
          description: r.note && r.note !== r.name ? `${r.name}, ${r.note}` : r.name,
          fromAccountId: r.walletId,
          toAccountId: r.transfer.toWalletId,
          amount: r.amount,
          charges: r.transfer.fee,
          ...(r.transfer.toCurrency ? { toAmount: r.transfer.received, toCurrency: r.transfer.toCurrency } : {}),
          kind: r.transfer.savings ? 'Wallet to savings' : 'Wallet to wallet',
          createdBy: uid,
          isHistoricBackfill: true,
          backfillBatchId: batchId,
        });
        done += 1;
        onProgress?.(done);
        continue;
      }
      await createTransactionWithAggregationWrite(
        {
          id: crypto.randomUUID(),
          date: when.date,
          occurredAt: when.occurredAt,
          timeSource: r.minutes === null ? 'recorded' : 'user',
          type: r.direction === 'Inflow' ? 'Income' : r.savings ? 'Savings' : 'Expense',
          description: r.note && r.note !== r.name ? `${r.name}, ${r.note}` : r.name,
          accountId: r.walletId,
          categoryId: r.categoryId,
          amount: r.amount,
          direction: r.direction,
          createdBy: uid,
          isHistoricBackfill: true,
          backfillBatchId: batchId,
          importId: r.importId,
        },
        ctx,
      );
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'it could not be saved.';
      throw Object.assign(new Error(`Stopped at line ${r.line}: ${reason} ${done} of ${rows.length} rows were added. Undo this import, fix the file and try again.`), { batchId });
    }
    done += 1;
    onProgress?.(done);
  }
  return batchId;
}

/** Deletes every row of the import, putting each wallet back (Dreda's deleteBackfillBatch). */
export const undoImport = (uid: string, batchId: string, ctx: CurrencyContext) => deleteBackfillBatch(uid, batchId, ctx);
