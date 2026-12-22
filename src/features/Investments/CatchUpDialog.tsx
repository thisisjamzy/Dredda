'use client';

import { useState } from 'react';
import { Actions, amount, catchUpReturns, formStyles as styles, pastChoices, PastReturns, pastTotals, useWalletWriter, type Done, type InvestmentView, type PaidInto, type PastState } from '@/src/entities/Money';
import { Dialog } from '@/src/shared/ui';

type Props = {
  onClose: () => void;
  investment: InvestmentView;
  wallets: { id: string; name: string; frozen: boolean }[];
  onDone: Done;
};

/** Several late returns at once: which came in and were never recorded, which were missed, and which are still owed. */
export function CatchUpDialog({ onClose, investment: v, wallets, onDone }: Props) {
  const late = v.overdue.filter((e) => !e.capital);
  const expected = Object.fromEntries(late.map((e) => [e.key, e.amount]));
  const [all, setAll] = useState<PastState>('owed');
  const [own, setOwn] = useState<Record<string, PastState>>({});
  const [typed, setTyped] = useState<Record<string, number>>(expected);
  const [into, setInto] = useState<PaidInto>({ where: 'wallet', walletId: v.source.plan?.walletId ?? null });
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const choices = pastChoices(late.map((e) => ({ key: e.key, date: e.date })), all, own, typed, 0);
  const t = pastTotals(choices);
  const paid = choices.filter((c) => c.state === 'paid');
  const toWallet = into.where === 'wallet';
  const problem = t.paid.days + t.missed.days === 0 ? 'Say which came in or were missed. The rest stay as owed to you.' : t.paid.days > 0 && toWallet && !into.walletId ? 'Choose the wallet they went into.' : paid.some((c) => c.amount <= 0) ? 'Type the amount of each payment that came in.' : null;

  const save = async () => {
    setTried(true);
    if (problem) return;
    const { ok, value } = await run((uid, ctx) =>
      catchUpReturns(
        uid,
        v,
        {
          add: toWallet ? paid.map((c) => ({ due: c.key, amount: c.amount, date: c.date, walletId: into.walletId! })) : [],
          settled: toWallet ? [] : paid.map((c) => ({ due: c.key, amount: c.amount })),
          missed: choices.filter((c) => c.state === 'missed').map((c) => c.key),
        },
        ctx,
      ),
    );
    if (!ok) return;
    onDone([t.paid.days ? `${amount(t.paid.amount)} recorded` : '', t.missed.days ? `${t.missed.days} marked as missed` : ''].filter(Boolean).join(', '), value ?? undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Late returns" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>{[v.name, v.runBy].filter(Boolean).join(', ')}</p>
        <PastReturns
          choices={choices}
          all={all}
          onAll={(s) => {
            setAll(s);
            setOwn({});
          }}
          onOne={(key, s) => setOwn((o) => ({ ...o, [key]: s }))}
          onAmount={(key, a) => setTyped((o) => ({ ...o, [key]: a }))}
          into={into}
          onInto={setInto}
          wallets={wallets}
        />
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          Save
        </Actions>
      </div>
    </Dialog>
  );
}
