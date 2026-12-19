// Home's recent transactions: the latest entries, transactions and
// transfers together, as table rows. Pure.

export type EntryKind = 'expense' | 'income' | 'savings' | 'transfer';

export interface RecentRow {
  id: string;
  kind: EntryKind;
  /** The basket item, else the category, else the description. */
  title: string;
  note: string;
  basket: string;
  category: string;
  /** Planned or Unplanned for expenses; nothing for the rest. */
  plan: 'Planned' | 'Unplanned' | null;
  wallet: string;
  /** Signed: money in is positive. Display currency. */
  amount: number;
  date: Date;
  href: string;
}

export interface TxIn {
  id: string;
  type: string;
  description: string;
  accountId: string;
  categoryId: string | null;
  amount: number;
  date: Date;
  bucketItem: { bucketId: string; itemId: string } | null;
}

export interface TransferIn {
  id: string;
  description: string;
  notes: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  date: Date;
  kind: string;
}

export interface Names {
  wallet: (id: string) => string;
  category: (id: string | null) => string;
  basket: (id: string) => string;
  item: (bucketId: string, itemId: string) => string | null;
  /** Native amount to display currency, by the wallet it moved through. */
  display: (amount: number, walletId: string) => number;
}

export function recentRows(txs: TxIn[], transfers: TransferIn[], names: Names, count = 6): RecentRow[] {
  const fromTx = txs.map((t): RecentRow => {
    const kind: EntryKind = t.type === 'Income' ? 'income' : t.type === 'Savings' ? 'savings' : 'expense';
    const item = t.bucketItem ? names.item(t.bucketItem.bucketId, t.bucketItem.itemId) : null;
    const category = names.category(t.categoryId);
    const title = item ?? (category || t.description || 'Entry');
    const value = names.display(t.amount, t.accountId);
    return {
      id: t.id,
      kind,
      title,
      note: title === t.description ? '' : t.description,
      basket: t.bucketItem ? names.basket(t.bucketItem.bucketId) : kind === 'income' ? 'Income' : 'Not in a basket',
      category,
      plan: kind === 'expense' ? (t.bucketItem ? 'Planned' : 'Unplanned') : null,
      wallet: names.wallet(t.accountId),
      amount: kind === 'income' ? value : -value,
      date: t.date,
      href: `/transactions/${t.id}`,
    };
  });
  const fromTransfers = transfers.map(
    (t): RecentRow => ({
      id: t.id,
      kind: 'transfer',
      title: `Moved to ${names.wallet(t.toAccountId)}`,
      note: t.description || t.notes,
      basket: 'Transfer',
      category: 'Between wallets',
      plan: null,
      wallet: names.wallet(t.fromAccountId),
      amount: -names.display(t.amount, t.fromAccountId),
      date: t.date,
      href: `/transactions/${t.id}`,
    }),
  );
  return [...fromTx, ...fromTransfers].sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, count);
}
