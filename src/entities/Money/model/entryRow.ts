// What one row of a list of entries says (handover, Transactions; build
// brief A0): the second line, the wallet, the signed amount and the chip.
// Pure, tested in test/moneyEntryRow.test.ts.

import { DEBT_WORD } from './ledger';
import type { RecentRow } from './recent';

export interface RowChip {
  label: string;
  /** Pale red for spending that was not planned; grey for the rest. */
  tone: 'plain' | 'off';
}

/** Under the name: the description, else the category. */
export function rowSecondLine(row: RecentRow): string {
  return row.note || row.category;
}

/** The wallet in red: one name, or "from → to" for a transfer. */
export function rowWallet(row: RecentRow): string {
  return row.kind === 'transfer' && row.toWallet ? `${row.wallet} → ${row.toWallet}` : row.wallet;
}

/** The amount as the row shows it: a sign on money in and out, none on a move. */
export function rowFigure(row: RecentRow): number {
  return row.kind === 'transfer' ? Math.abs(row.amount) : row.amount;
}

/** The chip under the amount on phones and tablets. */
export function rowChip(row: RecentRow): RowChip | null {
  if (row.kind === 'transfer') return null;
  if (row.debt) return { label: DEBT_WORD[row.debt], tone: 'plain' };
  if (row.kind === 'expense') return row.plan === 'Unplanned' ? { label: row.emergency ? 'Not planned*' : 'Not planned', tone: 'off' } : { label: row.basket, tone: 'plain' };
  if (row.kind === 'income') return row.inBasket ? { label: row.basket, tone: 'plain' } : { label: 'Unexpected', tone: 'plain' };
  return row.inBasket ? { label: row.basket, tone: 'plain' } : null;
}

/** The "In the budget?" column on computers. */
export function rowBudget(row: RecentRow): RowChip | null {
  if (row.debt) return { label: DEBT_WORD[row.debt], tone: 'plain' };
  if (row.kind === 'expense') return row.plan === 'Unplanned' ? { label: row.emergency ? 'Not planned*' : 'Not planned', tone: 'off' } : { label: 'Planned', tone: 'plain' };
  if (row.kind === 'income') return row.inBasket ? { label: 'Expected', tone: 'plain' } : { label: 'Unexpected', tone: 'plain' };
  return null;
}
