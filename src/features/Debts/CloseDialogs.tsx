'use client';

import { useState } from 'react';
import { Check, HandHeart, Scale, Trash2 } from 'lucide-react';
import { amount, AmountBox, amountOfEntry, closeDebt, closeWays, fcfa, removeDebt, useWalletWriter, type CloseWay, type DebtView, Actions, type Done } from '@/src/entities/Money';
import { ConfirmDialog, Dialog, RadioCards } from '@/src/shared/ui';
import { WalletField } from './fields';
import styles from './Debts.module.css';

const ICON = { full: Check, off: HandHeart, less: Scale };

/** Close the debt: paid in full, let off the rest, or settled for less. */
export function CloseDebtDialog({ onClose, now, debt: v, wallets, onDone }: { onClose: () => void; now: Date; debt: DebtView; wallets: { id: string; name: string; balance: number; frozen: boolean }[]; onDone: Done }) {
  const owed = v.side === 'owed';
  const [way, setWay] = useState<CloseWay>('full');
  const [text, setText] = useState('');
  const [walletId, setWalletId] = useState<string | null>(v.next?.walletId ?? v.source.planWalletId ?? v.source.walletId);
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const n = way === 'full' ? v.left : amountOfEntry(text);
  const wallet = wallets.find((w) => w.id === walletId);
  const needsWallet = v.source.walletId !== null;
  const problem =
    way === 'off'
      ? null
      : n <= 0
        ? 'Type the amount.'
        : way === 'less' && n >= v.left - 0.5
          ? 'That covers all of it. Choose paid in full instead.'
          : needsWallet && !wallet
            ? 'Choose the wallet.'
            : !owed && wallet && n > wallet.balance + 0.5
              ? `${wallet.name} has only ${fcfa(wallet.balance)}.`
              : null;

  const save = async () => {
    setTried(true);
    if (problem) return;
    const { ok, value } = await run((uid, ctx) => closeDebt(uid, v.id, { way, side: v.side, amount: n, date: now, walletId }, ctx));
    if (!ok) return;
    onDone(`${v.name} is closed`, value ?? undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Close the debt" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>
          {v.name} has {amount(v.left)} left. Once closed, it moves to your closed debts.
        </p>
        <RadioCards label="How was it settled?" value={way} options={closeWays(v).map((o) => ({ ...o, icon: ICON[o.value] }))} onChange={setWay} />
        {way === 'less' && <AmountBox value={text} onChange={setText} note={n > 0 && n < v.left ? `The other ${amount(v.left - n)} is written off` : undefined} />}
        {way !== 'off' && <WalletField label={owed ? 'Went into' : 'Paid from'} value={walletId} onChange={setWalletId} wallets={wallets.filter((w) => !w.frozen)} none={needsWallet ? undefined : 'No wallet'} />}
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          Close debt
        </Actions>
      </div>
    </Dialog>
  );
}

/** Delete: the debt and its plan go. Says what happens to the money already recorded. */
export function DeleteDebtDialog({ onClose, debt: v, walletName, onDeleted }: { onClose: () => void; debt: DebtView; walletName: (id: string | null) => string; onDeleted: () => void }) {
  const { run, busy, error } = useWalletWriter();
  const times = v.source.repayments.filter((r) => r.walletId).length;
  const { walletId, principal } = v.source;
  const what = v.source.repayments.length
    ? times > 0
      ? `The ${times === 1 ? 'repayment stays' : `${times} repayments stay`} in your transactions as ${v.side === 'owed' ? 'money in' : 'expenses'}. Only the debt and its plan are removed.`
      : 'Only the debt, its repayments and its plan are removed. Your balances do not change.'
    : walletId
      ? `The ${amount(principal)} recorded ${v.side === 'owed' ? 'out of' : 'into'} ${walletName(walletId)} is removed too, so its balance changes.`
      : 'Only the debt and its plan are removed. Your balances do not change.';
  return (
    <ConfirmDialog
      open
      onClose={onClose}
      icon={Trash2}
      title={`Delete ${v.name}?`}
      lead="This cannot be undone."
      cancelLabel="Cancel"
      confirmLabel="Delete debt"
      tone="accent"
      busy={busy}
      error={error}
      onConfirm={async () => {
        const { ok } = await run((uid, ctx) => removeDebt(uid, v.id, ctx));
        if (ok) onDeleted();
      }}
    >
      <p className={styles.info}>
        <span>{what}</span>
      </p>
    </ConfirmDialog>
  );
}
