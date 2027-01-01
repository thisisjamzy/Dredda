'use client';

import { PieChart, Trash2, TrendingUp, WalletCards } from 'lucide-react';
import { amount, deleteEffects, fcfa, joinNames, type LedgerRow } from '@/src/entities/Money';
import { Button, Dialog } from '@/src/shared/ui';
import { showDeleted } from './DeletedToast';
import { useDeleteEntries } from './useDeleteEntries';
import styles from './DeleteDialog.module.css';

type Props = {
  rows: LedgerRow[];
  open: boolean;
  onClose: () => void;
  onDeleted: () => void;
};

function walletLine(wallets: { name: string; change: number }[]): string {
  const parts = wallets.map((w) => (w.change > 0 ? `${w.name} gets ${amount(w.change)} back` : `${w.name} goes down by ${amount(-w.change)}`));
  return `${joinNames(parts)}.`;
}

/** Asks before deleting, and says what changes: each wallet's money and the budget. */
export function DeleteDialog({ rows, open, onClose, onDeleted }: Props) {
  const { run, busy, error, clearError } = useDeleteEntries();
  const effects = deleteEffects(rows);
  const one = rows.length === 1;
  const invested = rows.filter((r) => r.bucketId && r.investment?.part === 'put_in').reduce((s, r) => s + Math.abs(r.amount), 0);
  const title = one ? `Delete ${rows[0].title}?` : `Delete ${rows.length} transactions?`;
  const budget = [
    ...effects.baskets.map((b) => `${joinNames(b.names)} ${b.names.length === 1 ? 'shows' : 'show'} ${amount(b.amount)} less paid in ${b.month}.`),
    effects.unplanned > 0 ? `Unplanned spending drops by ${amount(effects.unplanned)}.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const close = () => {
    clearError();
    onClose();
  };

  return (
    <Dialog open={open} onClose={close} title={title} header={false}>
      <div className={styles.body}>
        <span className={styles.badge} aria-hidden>
          <Trash2 size={22} />
        </span>
        <h2 className={styles.title}>{title}</h2>
        <p className={styles.lead}>
          {fcfa(effects.total)}
          {one ? `: ${effects.names[0]}.` : ` in all: ${joinNames(effects.names)}.`}
        </p>
        <ul className={styles.effects}>
          {effects.wallets.length > 0 && (
            <li>
              <WalletCards size={20} aria-hidden className={styles.icon} />
              <div>
                <p className={styles.effectTitle}>{effects.wallets.every((w) => w.change > 0) ? 'The money goes back' : 'Your wallets change'}</p>
                <p className={styles.effectText}>{walletLine(effects.wallets)}</p>
              </div>
            </li>
          )}
          {budget && (
            <li>
              <PieChart size={20} aria-hidden className={styles.icon} />
              <div>
                <p className={styles.effectTitle}>The budget changes</p>
                <p className={styles.effectText}>{budget}</p>
              </div>
            </li>
          )}
          {invested > 0 && (
            <li>
              <TrendingUp size={20} aria-hidden className={styles.icon} />
              <div>
                <p className={styles.effectTitle}>Your investments change</p>
                <p className={styles.effectText}>{amount(invested)} less is put in.</p>
              </div>
            </li>
          )}
        </ul>
        <p className={styles.note}>You can undo it straight after.</p>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <Button variant="secondary" onClick={close} className={styles.keep}>
            {one ? 'Keep it' : 'Keep them'}
          </Button>
          <Button
            loading={busy}
            className={styles.delete}
            onClick={async () => {
              const undo = await run(rows);
              if (!undo) return;
              showDeleted(one ? `${rows[0].title} deleted` : `${rows.length} transactions deleted`, undo);
              onDeleted();
            }}
          >
            Delete
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
