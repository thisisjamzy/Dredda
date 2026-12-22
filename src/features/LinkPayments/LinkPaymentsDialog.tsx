'use client';

import { useState } from 'react';
import { Actions, amount, formStyles, shortDay, type Done, type PaymentMatch } from '@/src/entities/Money';
import { Checkbox, Dialog, PressButton } from '@/src/shared/ui';
import { useLinkPayments } from './useLinkPayments';
import styles from './LinkPayments.module.css';

const FIRST = 12;

type Props = {
  onClose: () => void;
  title: string;
  lead: string;
  matches: PaymentMatch[];
  /** Name the item each payment would go to (several items at once). */
  showItem?: boolean;
  walletName: (id: string | null) => string;
  onDone: Done;
};

/** Recorded payments to tick, one by one, before any is linked. */
export function LinkPaymentsDialog({ onClose, title, lead, matches, showItem = false, walletName, onDone }: Props) {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [shown, setShown] = useState(FIRST);
  const [tried, setTried] = useState(false);
  const { link, busy, error } = useLinkPayments(onDone);
  const chosen = matches.filter((m) => ticked.has(m.id));
  const toggle = (id: string) =>
    setTicked((t) => {
      const next = new Set(t);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const save = async () => {
    setTried(true);
    if (chosen.length && (await link(chosen))) onClose();
  };
  return (
    <Dialog open onClose={onClose} title={title} phone="page">
      <div className={formStyles.body}>
        <p className={formStyles.lead}>{lead}</p>
        {matches.length === 0 ? (
          <p className={styles.empty}>No other payment is recorded this month. Record it first, and it will count here.</p>
        ) : (
          <div>
            <ul>
              {matches.slice(0, shown).map((m) => (
                <li key={m.id}>
                  <div className={styles.row} onClick={() => toggle(m.id)}>
                    <Checkbox checked={ticked.has(m.id)} onChange={() => toggle(m.id)} label={`${m.name}, ${amount(m.amount)}, ${shortDay(m.date)}`} />
                    <span className={styles.text}>
                      <span className={styles.strong}>{m.name}</span>
                      <span className={styles.muted}>
                        {shortDay(m.date)}, {walletName(m.walletId)}
                      </span>
                      {showItem && <span className={styles.muted}>For {m.itemName}</span>}
                      {m.why && <span className={styles.muted}>{m.why}</span>}
                    </span>
                    <span className={styles.strong}>{amount(m.amount)}</span>
                  </div>
                </li>
              ))}
            </ul>
            {matches.length > shown && (
              <PressButton className={styles.link} onClick={() => setShown((n) => n + FIRST)}>
                Show more
              </PressButton>
            )}
          </div>
        )}
        <Actions onCancel={onClose} onSave={save} busy={busy} disabled={matches.length === 0} error={tried && !chosen.length ? 'Tick the payments to link.' : error}>
          {chosen.length > 1 ? `Link ${chosen.length} payments` : 'Link payment'}
        </Actions>
      </div>
    </Dialog>
  );
}
