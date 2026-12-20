'use client';

import { useState } from 'react';
import { ArrowUpDown, CalendarDays, ChartColumn, Trash2 } from 'lucide-react';
import { amount, countsAsSavings, deleteWallet, fcfa, useWalletWriter, type DeleteDone, type DuePayment, type WalletView } from '@/src/entities/Money';
import { ConfirmDialog, Select } from '@/src/shared/ui';
import styles from './DeleteWallet.module.css';

const EXPENSE = 'expense';

type Props = {
  open: boolean;
  onClose: () => void;
  wallet: WalletView;
  wallets: WalletView[];
  /** This month's payments due from the wallet (their key is item@month). */
  payments: DuePayment[];
  /** The wallet as stored: its own currency's balance, and any lock or freeze. */
  stored: { currentBalance: number; lockedAmount: number; frozen: boolean } | null;
  /** done is null in the preview, where nothing is written. */
  onDeleted: (done: DeleteDone | null) => void;
};

/** Delete a wallet from Edit, saying first what happens to its records:
 *  its money moves (or is recorded as spent), its payments move with it. */
export function DeleteWalletDialog({ open, onClose, wallet, wallets, payments, stored, onDeleted }: Props) {
  const others = wallets.filter((w) => w.id !== wallet.id && !w.frozen);
  const spendable = others.filter((w) => !countsAsSavings(w));
  const firstChoice = (spendable[0] ?? others[0])?.id ?? EXPENSE;
  const [moveTo, setMoveTo] = useState(firstChoice);
  const [payFrom, setPayFrom] = useState((spendable[0] ?? others[0])?.id ?? '');
  const { run, busy, error, clearError } = useWalletWriter();
  const hasMoney = wallet.balance > 0.5;
  const asExpense = moveTo === EXPENSE;
  const paymentsTo = asExpense ? payFrom : moveTo;
  const due = payments.reduce((s, p) => s + p.amount, 0);
  const options = [...others.map((w) => ({ value: w.id, label: `${w.name}, ${fcfa(w.balance)}` })), { value: EXPENSE, label: 'Record as an expense' }];

  const close = () => {
    clearError();
    onClose();
  };
  const confirm = async () => {
    const items = [...new Map(payments.map((p) => [p.key.split('@')[0], { bucketId: p.bucketId, itemId: p.key.split('@')[0] }])).values()];
    const { ok, value } = await run((uid, ctx) =>
      deleteWallet(
        uid,
        {
          walletId: wallet.id,
          walletName: wallet.name,
          balance: stored?.currentBalance ?? wallet.balance,
          toWalletId: paymentsTo || null,
          recordAsExpense: asExpense,
          payments: items,
        },
        ctx,
        { lockedAmount: stored?.lockedAmount ?? 0, frozen: stored?.frozen ?? false },
      ),
    );
    if (ok) onDeleted(value);
  };

  const wallet2 = (id: string) => others.find((w) => w.id === id)?.name ?? 'another wallet';

  return (
    <ConfirmDialog
      open={open}
      onClose={close}
      icon={Trash2}
      title={`Delete ${wallet.name}?`}
      lead="Here is what happens to its records if you go ahead."
      cancelLabel="Keep wallet"
      confirmLabel="Delete wallet"
      busy={busy}
      error={error}
      onConfirm={confirm}
    >
      <ul className={styles.effects}>
        <li>
          <ArrowUpDown size={20} aria-hidden className={styles.icon} />
          <div>
            <p className={styles.effectTitle}>Past entries stay</p>
            <p className={styles.effectText}>You still see them in your history.</p>
          </div>
        </li>
        {payments.length > 0 && (
          <li>
            <CalendarDays size={20} aria-hidden className={styles.icon} />
            <div>
              <p className={styles.effectTitle}>
                {payments.length} upcoming {payments.length === 1 ? 'payment moves' : 'payments move'}
              </p>
              <p className={styles.effectText}>
                {fcfa(due)} will be paid from {paymentsTo ? wallet2(paymentsTo) : 'the wallet you choose below'}.
              </p>
            </div>
          </li>
        )}
        <li>
          <ChartColumn size={20} aria-hidden className={styles.icon} />
          <div>
            <p className={styles.effectTitle}>Its card and charts go</p>
            <p className={styles.effectText}>You can no longer open this wallet or see its cash flow.</p>
          </div>
        </li>
      </ul>
      {hasMoney && (
        <div className={styles.choice}>
          <Select label={`Move its ${fcfa(wallet.balance)} to`} showLabel value={moveTo} options={options} onChange={setMoveTo} />
          <p className={styles.hint}>
            {asExpense ? `${amount(wallet.balance)} is recorded as spent from ${wallet.name}.` : 'Already spent or lost? Choose Record as an expense.'}
          </p>
        </div>
      )}
      {(asExpense || !hasMoney) && payments.length > 0 && (
        <Select label="Pay its payments from" showLabel value={payFrom} options={others.map((w) => ({ value: w.id, label: w.name }))} onChange={setPayFrom} />
      )}
      <p className={styles.note}>You can undo this straight after.</p>
    </ConfirmDialog>
  );
}
