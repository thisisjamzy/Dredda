'use client';

import { ArrowRight, CircleAlert, Lock, LockOpen } from 'lucide-react';
import { amount, blockEffect, fcfa, setBlocked, useWalletWriter, type Cover, type WalletView } from '@/src/entities/Money';
import { ConfirmDialog } from '@/src/shared/ui';
import styles from './BlockWallet.module.css';

type Props = {
  open: boolean;
  onClose: () => void;
  wallet: WalletView;
  wallets: WalletView[];
  /** This month's payments due from the wallet. */
  cover: Cover;
  onDone: (blocked: boolean) => void;
};

/** Block a wallet's money as savings, or unblock it, after showing what
 *  happens to the spendable and savings totals. */
export function BlockWalletDialog({ open, onClose, wallet, wallets, cover, onDone }: Props) {
  const { run, busy, error, clearError } = useWalletWriter();
  const block = !wallet.blocked;
  const { before, after } = blockEffect(wallets, wallet.id, block);

  const close = () => {
    clearError();
    onClose();
  };
  const confirm = async () => {
    const { ok } = await run((uid) => setBlocked(uid, wallet.id, block));
    if (ok) onDone(block);
  };

  return (
    <ConfirmDialog
      open={open}
      onClose={close}
      icon={block ? Lock : LockOpen}
      title={block ? 'Block this money?' : 'Unblock this money?'}
      lead={
        block
          ? `The ${fcfa(wallet.balance)} in ${wallet.name}, and any money that comes in, will count as savings. To spend it, you move it to another wallet or unblock it.`
          : `You will be able to spend from ${wallet.name} again, and its ${fcfa(wallet.balance)} will stop counting as savings.`
      }
      cancelLabel={block ? 'Not now' : 'Keep it blocked'}
      confirmLabel={block ? 'Block money' : 'Unblock money'}
      tone="accent"
      busy={busy}
      error={error}
      onConfirm={confirm}
    >
      <dl className={styles.change}>
        <div>
          <dt>Spendable</dt>
          <dd>
            <span className={styles.was}>{amount(before.spendable)}</span>
            <ArrowRight size={16} aria-label="becomes" />
            <strong>{amount(after.spendable)}</strong>
          </dd>
        </div>
        <div>
          <dt>Savings</dt>
          <dd>
            <span className={styles.was}>{amount(before.savings)}</span>
            <ArrowRight size={16} aria-label="becomes" />
            <strong>{amount(after.savings)}</strong>
          </dd>
        </div>
      </dl>
      {block && cover.count > 0 && (
        <p className={styles.warning}>
          <CircleAlert size={18} aria-hidden className={styles.warningIcon} />
          {cover.count} {cover.count === 1 ? 'payment' : 'payments'} worth {amount(cover.needed)} {cover.count === 1 ? 'is' : 'are'} due from this wallet. Choose another wallet for{' '}
          {cover.count === 1 ? 'it' : 'them'}, or unblock it in time.
        </p>
      )}
    </ConfirmDialog>
  );
}
