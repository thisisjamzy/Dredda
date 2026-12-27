'use client';

// Each wallet: what it needs for what is planned from it, what it has, and
// the bills behind it (James, 27 December 2026).

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { amount, dayWord, type WalletNeed } from '@/src/entities/Money';
import { PressButton } from '@/src/shared/ui';
import styles from './BudgetPages.module.css';

type Props = {
  wallets: WalletNeed[];
  /** A month ahead: "has" is the income planned into it. */
  ahead: boolean;
  monthLabel: string;
};

export function WalletNeeds({ wallets, ahead, monthLabel }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const shown = wallets.filter((w) => w.needs > 0.5 || w.has > 0.5).sort((a, b) => b.short - a.short || b.needs - a.needs);
  if (!shown.length) return null;
  return (
    <section className={styles.needs} aria-labelledby="wallet-needs">
      <h2 id="wallet-needs" className={styles.needsTitle}>
        Each wallet
      </h2>
      <p className={styles.muted}>{ahead ? `What each wallet needs in ${monthLabel}, against the income planned into it. Money already in a wallet then lowers what to move.` : `What each wallet still has to pay this month, against what is in it now.`}</p>
      <ul>
        {shown.map((w) => {
          const isOpen = open === w.id;
          return (
            <li key={w.id} className={styles.need}>
              <PressButton className={styles.needHead} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : w.id)}>
                <span className={styles.needName}>{w.name}</span>
                <span className={w.short > 0.5 ? styles.needShort : styles.needOk}>{w.short > 0.5 ? `Short ${amount(w.short)}` : w.needs > 0.5 ? 'Covered' : `${amount(w.spare)} spare`}</span>
                <ChevronDown size={18} aria-hidden className={isOpen ? styles.needChevOpen : styles.needChev} />
              </PressButton>
              <dl className={styles.needFigures}>
                <div>
                  <dt>Needs</dt>
                  <dd>{amount(w.needs)}</dd>
                </div>
                <div>
                  <dt>{ahead ? 'Income into it' : 'Has'}</dt>
                  <dd>{amount(w.has)}</dd>
                </div>
                <div>
                  <dt>{w.short > 0.5 ? 'Short' : 'Spare'}</dt>
                  <dd>{amount(w.short > 0.5 ? w.short : w.spare)}</dd>
                </div>
              </dl>
              {isOpen && (
                <ul className={styles.needBills}>
                  {w.bills.length === 0 ? (
                    <li className={styles.muted}>Nothing planned from it.</li>
                  ) : (
                    w.bills.map((b) => (
                      <li key={b.key} className={styles.needBill}>
                        <span>
                          {b.name}
                          <span className={styles.muted}>
                            {' '}
                            {b.basket}
                            {b.date ? `, ${dayWord(b.date)}` : ''}
                            {b.move ? ', a move out' : ''}
                          </span>
                        </span>
                        <span>{amount(b.amount)}</span>
                      </li>
                    ))
                  )}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
