'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Actions, amount, AmountBox, amountOfEntry, CLOSE_INVESTMENT_WAYS, closeInvestment, closeWords, deleteWords, formStyles as styles, Note, removeInvestment, useWalletWriter, WalletField, type CloseInvestmentWay, type Done, type InvestmentView } from '@/src/entities/Money';
import { ConfirmDialog, Dialog, RadioCards } from '@/src/shared/ui';

/** Close the investment: money taken out, a share sold, or it failed. */
export function CloseInvestmentDialog({ onClose, now, investment: v, wallets, onDone }: { onClose: () => void; now: Date; investment: InvestmentView; wallets: { id: string; name: string; frozen: boolean }[]; onDone: Done }) {
  const [way, setWay] = useState<CloseInvestmentWay>('out');
  const [text, setText] = useState('');
  const [walletId, setWalletId] = useState<string | null>(v.source.plan?.walletId ?? null);
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const failed = way === 'failed';
  const n = failed ? 0 : amountOfEntry(text);
  const problem = failed ? null : n <= 0 ? (way === 'sold' ? 'Type the price you got.' : 'Type what came back.') : !walletId ? 'Choose the wallet it went into.' : null;

  const save = async () => {
    setTried(true);
    if (problem) return;
    const { ok, value } = await run((uid, ctx) => closeInvestment(uid, v, { way, amount: n, date: now, walletId }, ctx));
    if (!ok) return;
    onDone(`${v.name} is closed`, value ?? undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Close the investment" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>
          {v.left > 0.5 ? `${v.name} has ${amount(v.left)} still to recover.` : `${v.name} has paid back what you put in.`} Once closed, it moves to your closed investments.
        </p>
        <RadioCards label="How did it end?" value={way} options={CLOSE_INVESTMENT_WAYS} onChange={setWay} />
        {!failed && (
          <>
            <AmountBox label={way === 'sold' ? 'Price you got' : 'What came back'} value={text} onChange={setText} />
            <WalletField label="Went into" value={walletId} onChange={setWalletId} wallets={wallets.filter((w) => !w.frozen)} />
          </>
        )}
        {(failed || n > 0) && <Note>{closeWords(v, n)}</Note>}
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          Close investment
        </Actions>
      </div>
    </Dialog>
  );
}

/** Delete: the investment and its plan go; its entries stay in Transactions. */
export function DeleteInvestmentDialog({ onClose, investment: v, onDeleted }: { onClose: () => void; investment: InvestmentView; onDeleted: () => void }) {
  const { run, busy, error } = useWalletWriter();
  return (
    <ConfirmDialog
      open
      onClose={onClose}
      icon={Trash2}
      title={`Delete ${v.name}?`}
      lead="This cannot be undone."
      cancelLabel="Cancel"
      confirmLabel="Delete investment"
      tone="accent"
      busy={busy}
      error={error}
      onConfirm={async () => {
        const { ok } = await run((uid) => removeInvestment(uid, v.id));
        if (ok) onDeleted();
      }}
    >
      <p className={styles.info}>
        <span>{deleteWords(v.source)}</span>
      </p>
    </ConfirmDialog>
  );
}
