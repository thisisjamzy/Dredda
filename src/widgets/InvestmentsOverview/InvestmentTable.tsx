'use client';

import { AlertCircle } from 'lucide-react';
import { Amount, returnWords, rowLine, Words, type InvestmentView } from '@/src/entities/Money';
import { PressLink } from '@/src/shared/ui';
import { DebtRing, recordListStyles as styles } from '../DebtsOverview';
import own from './InvestmentTable.module.css';

/** Every investment: how much has come back, what is still to recover, and the next return. */
export function InvestmentTable({ investments }: { investments: InvestmentView[] }) {
  return (
    <div className={own.table}>
      <div className={`${styles.columns} ${own.head}`} data-cols aria-hidden>
        <span>Investment</span>
        <span>Still to recover</span>
        <span className={styles.end}>Next return</span>
      </div>
      <ul>
        {investments.map((v) => {
          const next = returnWords(v);
          return (
            <li key={v.id}>
              <PressLink href={`/investments/${encodeURIComponent(v.id)}`} className={styles.row}>
                <DebtRing percent={v.percent} side="owe" said="recovered" />
                <span className={styles.rowBody} data-cols>
                  <span className={styles.text}>
                    <span className={styles.name}>{v.name}</span>
                    <span className={styles.who}>{rowLine(v)}</span>
                    <span className={`${styles.phoneNext} ${own.phoneNext} ${next.overdue ? styles.overdue : v.open ? styles.red : styles.who}`}>
                      {next.overdue && <AlertCircle size={14} aria-hidden />}
                      <Words text={next.short} />
                    </span>
                  </span>
                  <span className={`${styles.left} ${own.left}`}>
                    <span className={styles.name}>
                      <Amount value={v.left} />
                      <span className={`${styles.wideWord} ${own.wideWord}`}> to recover</span>
                    </span>
                    <span className={styles.who}>
                      of <Amount value={v.putIn} />
                    </span>
                  </span>
                  <span className={`${styles.next} ${own.next}`}>
                    <span className={styles.name}><Words text={next.amount} /></span>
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
