import type { ReactNode } from 'react';
import { basketLabel, categoryLabel, type LedgerRow } from '../model/ledger';
import { rowBudget, rowChip, rowFigure, rowSecondLine, rowWallet, type RowChip } from '../model/entryRow';
import type { RecentRow } from '../model/recent';
import { Amount } from './Amount';
import { EntryIcon } from './EntryIcon';
import styles from './EntryRow.module.css';

/** The class for whatever holds a row (a button, a link): it lays the parts out. */
export const entryRowClass = styles.row;

function Chip({ chip, className }: { chip: RowChip | null; className: string }) {
  return <span className={className}>{chip && <span className={`${styles.chip} ${chip.tone === 'off' ? styles.chipOff : ''}`}>{chip.label}</span>}</span>;
}

type Props = {
  row: RecentRow;
  /** The time, or the date and time where there is no day heading. */
  time: string;
  /** In place of the wallet: what was left in it, on a wallet's own page. */
  wallet?: ReactNode;
};

/** One entry (build brief A0): the icon, the name and a second line, the
 *  wallet in red; the signed amount, the time and a chip. Computers lay the
 *  same parts out as table columns. Put it inside an element with
 *  `entryRowClass`. */
export function EntryRow({ row, time, wallet }: Props) {
  const ledger = 'route' in row ? (row as LedgerRow) : null;
  return (
    <>
      <span className={styles.icon}>
        <EntryIcon row={row} />
      </span>
      <span className={styles.title}>{row.title}</span>
      <span className={styles.second}>
        <span className={styles.secondNarrow}>{rowSecondLine(row)}</span>
        <span className={styles.secondWide}>{row.note}</span>
      </span>
      <span className={styles.basket}>
        <span>{ledger ? basketLabel(ledger) : row.basket}</span>
        <span className={styles.category}>{ledger ? categoryLabel(ledger) : row.category}</span>
      </span>
      <Chip chip={rowBudget(row)} className={styles.budget} />
      <span className={styles.wallet}>{wallet ?? rowWallet(row)}</span>
      <Amount value={rowFigure(row)} signed={row.kind !== 'transfer'} className={styles.figure} />
      <span className={styles.time}>{time}</span>
      <Chip chip={rowChip(row)} className={styles.chipCell} />
    </>
  );
}

/** The column heads of the table on computers; hidden on smaller screens. */
export function EntryRowHead({ wallet = 'Wallet', amount = 'Amount and time' }: { wallet?: string; amount?: string }) {
  return (
    <div className={styles.head} aria-hidden>
      <span className={styles.headName}>Basket item</span>
      <span>Basket and category</span>
      <span>In the budget?</span>
      <span>{wallet}</span>
      <span className={styles.right}>{amount}</span>
    </div>
  );
}
