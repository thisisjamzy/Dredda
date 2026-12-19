import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, PiggyBank } from 'lucide-react';
import type { RecentRow } from '../model/recent';
import styles from './EntryIcon.module.css';

/** The round arrow before every entry: out, in, moved or saved. Red when
 *  the spending was not planned; on phones that colour is the only sign. */
export function EntryIcon({ row, size = 'md' }: { row: Pick<RecentRow, 'kind' | 'plan'>; size?: 'md' | 'lg' }) {
  const Glyph = row.kind === 'income' ? ArrowDownLeft : row.kind === 'transfer' ? ArrowLeftRight : row.kind === 'savings' ? PiggyBank : ArrowUpRight;
  return (
    <span className={`${styles.icon} ${size === 'lg' ? styles.lg : ''} ${row.plan === 'Unplanned' ? styles.unplanned : ''}`}>
      <Glyph size={18} aria-hidden />
    </span>
  );
}
