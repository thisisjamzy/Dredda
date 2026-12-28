'use client';

import { useState } from 'react';
import { Lock, Trash2 } from 'lucide-react';
import { walletCardNumber } from '@/src/core/viewmodels/wallets';
import { dayMonthYear } from '@/src/shared/lib/dates';
import { BlockChoice, editWallet, fcfa, nameProblems, patternOf, ToneChoice, TypeChoice, UseChoice, useWalletWriter, WalletCard, type WalletTone, type WalletView } from '@/src/entities/Money';
import { Button, Dialog, PressButton, TextField } from '@/src/shared/ui';
import styles from './EditWallet.module.css';

type Props = {
  open: boolean;
  onClose: () => void;
  wallet: WalletView;
  wallets: WalletView[];
  onSaved: () => void;
  /** "Delete this wallet": the screen opens the delete question. */
  onDelete: () => void;
};

interface Form {
  name: string;
  shortName: string;
  type: string;
  use: string | null;
  tone: WalletTone;
  colour: string | null;
  blocked: boolean;
}

const formOf = (w: WalletView): Form => ({ name: w.name, shortName: w.shortName, type: w.type, use: w.use, tone: w.tone, colour: w.colour ?? null, blocked: w.blocked });

/** Edit a wallet's name, type, use, colour and block. The figures Dredda
 *  works out (what is in it, the starting amount) are shown, never edited. */
export function EditWalletDialog(props: Props) {
  // A fresh form each time it opens, from the wallet as it is now.
  return props.open ? <EditForm key={props.wallet.id} {...props} /> : null;
}

function EditForm({ open, onClose, wallet, wallets, onSaved, onDelete }: Props) {
  const [form, setForm] = useState<Form>(() => formOf(wallet));
  const [tried, setTried] = useState(false);
  const { run, busy, error, clearError } = useWalletWriter();
  const problems = nameProblems(form.name, form.shortName, wallets, wallet.id);
  const savings = form.type === 'Savings Account';

  const close = () => {
    clearError();
    onClose();
  };
  const save = async () => {
    if (problems.name || problems.shortName) {
      setTried(true);
      return;
    }
    const { ok } = await run((uid) => editWallet(uid, wallet.id, { ...form, blocked: savings ? false : form.blocked }));
    if (ok) onSaved();
  };

  return (
    <Dialog open={open} onClose={close} title="Edit wallet" wide phone="page">
      <div className={styles.layout}>
        <div className={styles.form}>
          <div className={styles.names}>
            <TextField label="Wallet name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={tried ? problems.name : null} autoComplete="off" />
            <TextField
              label="Abbreviation"
              value={form.shortName}
              maxLength={5}
              onChange={(e) => setForm({ ...form, shortName: e.target.value.toUpperCase() })}
              hint="Used in charts."
              error={tried ? problems.shortName : null}
              autoComplete="off"
            />
          </div>
          <TypeChoice value={form.type} extra={wallet.type} onChange={(type) => setForm({ ...form, type })} />
          <UseChoice value={form.use} onChange={(use) => setForm({ ...form, use })} />

          <section className={styles.setBy} aria-labelledby="set-by">
            <h3 id="set-by" className={styles.setByTitle}>
              Set by Dredda <Lock size={14} aria-hidden />
            </h3>
            <dl className={styles.setByFacts}>
              <div>
                <dt>In it now</dt>
                <dd>{fcfa(wallet.balance)}</dd>
              </div>
              <div>
                <dt>Wallet number</dt>
                <dd>{walletCardNumber(wallet.id)}</dd>
              </div>
              <div>
                <dt>Starting amount</dt>
                <dd>{fcfa(wallet.startingBalance)}</dd>
              </div>
              {wallet.createdAt && (
                <div>
                  <dt>Added on</dt>
                  <dd>{dayMonthYear(wallet.createdAt)}</dd>
                </div>
              )}
            </dl>
            <p className={styles.muted}>Only income, expenses and transfers change the amount.</p>
          </section>

          {!savings && <BlockChoice blocked={form.blocked} onChange={(blocked) => setForm({ ...form, blocked })} />}
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
        </div>
        <aside className={styles.preview} aria-label="How the card will look">
          <WalletCard id={wallet.id} name={form.name.trim()} type={form.type} balance={wallet.balance} tone={form.tone} colour={form.colour} pattern={patternOf({ type: form.type, blocked: form.blocked })} size="lg" />
          <ToneChoice value={form.tone} colour={form.colour} onChange={(tone, colour) => setForm({ ...form, tone, colour })} />
        </aside>
      </div>
      <div className={styles.actions}>
        <PressButton className={styles.delete} onClick={onDelete}>
          <Trash2 size={18} aria-hidden />
          Delete this wallet
        </PressButton>
        <div className={styles.saveRow}>
          <Button variant="secondary" block={false} onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button block={false} onClick={save} loading={busy}>
            Save changes
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
