import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { amount, shortMonth, type BasketFlow, type PlanRow } from '@/src/entities/Money';
import { PressButton, PressLink } from '@/src/shared/ui';
import styles from './BasketDetail.module.css';

type Props = {
  rows: PlanRow[];
  flow: BasketFlow;
  /** One-time baskets show the month under the day ("4 Jan"); the rest the weekday ("18 Fri"). */
  wholeBasket: boolean;
  categoryName: (id: string | null) => string;
  walletName: (id: string | null) => string;
  /** Where Pay (or It came in, or Move) goes for a row; null for none. */
  actionHref: (row: PlanRow) => string | null;
  /** Opens the item. */
  onOpen?: (row: PlanRow) => void;
  tools: ReactNode;
  empty: ReactNode;
  /** The rows in sections by rhythm. Left out: one list. */
  sections?: { title: string | null; rows: PlanRow[] }[];
  /** How far what is left of a line goes, by item. */
  pace?: ReadonlyMap<string, string>;
};

const ACTION: Record<BasketFlow, string> = { expense: 'Pay', transfer: 'Move', income: 'It came in', savings: 'Move' };
const dayMon = (d: Date) => `${d.getDate()} ${shortMonth(d)}`;

/** Items: a date tile (or a tick once paid), what it is, and its amount with Pay. */
export function BasketItems({ rows, flow, wholeBasket, categoryName, walletName, actionHref, onOpen, tools, empty, sections = [{ title: null, rows }], pace }: Props) {
  const where = (r: PlanRow) => {
    if (flow === 'savings') return [categoryName(r.categoryId) || 'Savings', r.walletId && r.toWalletId ? `${walletName(r.walletId)} to ${walletName(r.toWalletId)}` : walletName(r.toWalletId ?? r.walletId)];
    return [categoryName(r.categoryId), walletName(flow === 'income' ? (r.toWalletId ?? r.walletId) : r.walletId)];
  };
  return (
    <section className={styles.items} aria-labelledby="items-title">
      <div className={styles.itemsHead}>
        <h2 id="items-title" className={styles.h2}>
          Items
        </h2>
        <div className={styles.tools}>{tools}</div>
      </div>
      {rows.length === 0 ? (
        empty
      ) : (
        sections.map((s) => (
        <div key={s.title ?? 'all'} className={styles.rhythm}>
        {s.title && <h3 className={styles.rhythmTitle}>{s.title}</h3>}
        <ul className={styles.rows}>
          {s.rows.map((r) => {
            const href = r.done ? null : actionHref(r);
            const detail = [r.done && r.paidOn ? dayMon(r.paidOn) : null, ...(r.done ? [] : [pace?.get(r.itemId)]), ...where(r)].filter(Boolean).join(', ');
            return (
              <li key={r.key} className={styles.row}>
                {r.done ? (
                  <span className={`${styles.tile} ${styles.tileDone}`} aria-label="Paid">
                    <Check size={18} aria-hidden />
                  </span>
                ) : (
                  <span className={styles.tile} aria-label={r.due ? r.due.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : 'No date'}>
                    <span className={styles.tileDay} aria-hidden>
                      {r.due ? r.due.getDate() : ''}
                    </span>
                    <span className={styles.tileWord} aria-hidden>
                      {r.due ? (wholeBasket ? shortMonth(r.due) : r.due.toLocaleString('en-GB', { weekday: 'short' })) : ''}
                    </span>
                  </span>
                )}
                {onOpen ? (
                  <PressButton className={`${styles.rowText} ${styles.rowOpen}`} aria-label={`Open ${r.name}`} onClick={() => onOpen(r)}>
                    <span className={styles.rowName}>{r.name}</span>
                    <span className={styles.rowDetail}>{detail}</span>
                  </PressButton>
                ) : (
                  <span className={styles.rowText}>
                    <span className={styles.rowName}>{r.name}</span>
                    <span className={styles.rowDetail}>{detail}</span>
                  </span>
                )}
                <span className={`${styles.rowAmount} ${r.done ? styles.rowAmountDone : ''}`}>
                  {amount(r.done ? r.paid : r.amount)}
                  {!r.done && r.paid > 0.5 && <span className={styles.rowPart}>{amount(r.paid)} paid</span>}
                </span>
                {href && (
                  <PressLink href={href} className={styles.action}>
                    {ACTION[flow]}
                  </PressLink>
                )}
              </li>
            );
          })}
        </ul>
        </div>
        ))
      )}
    </section>
  );
}
