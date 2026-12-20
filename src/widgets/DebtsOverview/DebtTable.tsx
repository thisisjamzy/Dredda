'use client';

import { AlertCircle } from 'lucide-react';
import { amount, nextWords, type DebtView } from '@/src/entities/Money';
import { PressLink } from '@/src/shared/ui';
import { DebtRing } from './DebtRing';
import styles from './DebtsOverview.module.css';

/** Every debt: how much is paid back, what is left, and what comes next. */
export function DebtTable({ debts }: { debts: DebtView[] }) {
  return (
    <div>
      <div className={styles.columns} aria-hidden>
        <span>Debt</span>
        <span>What is left</span>
        <span className={styles.end}>Next payment</span>
      </div>
      <ul>
        {debts.map((v) => {
          const next = nextWords(v);
          return (
            <li key={v.id}>
              <PressLink href={`/debts/${encodeURIComponent(v.id)}`} className={styles.row}>
                <DebtRing percent={v.percent} side={v.side} />
                <span className={styles.rowBody}>
                  <span className={styles.text}>
                    <span className={styles.name}>{v.name}</span>
                    <span className={styles.who}>{v.who}</span>
                    <span className={`${styles.phoneNext} ${next.overdue ? styles.overdue : v.open ? styles.red : styles.who}`}>
                      {next.overdue && <AlertCircle size={14} aria-hidden />}
                      {next.short}
                    </span>
                  </span>
                  <span className={styles.left}>
                    <span className={styles.name}>
                      {amount(v.left)}
                      <span className={styles.wideWord}> left</span>
                    </span>
                    <span className={styles.who}>of {amount(v.principal)}</span>
                  </span>
                  <span className={styles.next}>
                    <span className={styles.name}>{next.amount}</span>
                    <span className={next.overdue ? styles.overdue : styles.who}>
                      {next.overdue && <AlertCircle size={14} aria-hidden />}
                      {next.when}
                    </span>
                  </span>
                </span>
              </PressLink>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
