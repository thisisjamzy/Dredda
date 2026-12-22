'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeftRight } from 'lucide-react';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { amount, incomePage, monthChoices, monthWord, useBudget, type BudgetCardView } from '@/src/entities/Money';
import { dayMonthYear } from '@/src/shared/lib/dates';
import { BudgetCard, MonthPicker } from '@/src/widgets/BudgetMonth';
import { PageHead, plainChoices } from './parts';
import styles from './Pages.module.css';

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** One income in one month (build kit M2.2): what it is planned to pay for, what was paid from it, and what is left. */
export function IncomeScreen({ lineId }: { lineId: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const data = useBudget(params.get('month'));
  const { now, month, budget, entries, wallets, walletName } = data;
  const current = monthKeyOf(now);
  const word = monthWord(month);
  const query = month === current ? '' : `?month=${month}`;
  const view = useMemo(() => incomePage(lineId, { month, now, budget, entries, wallets, fmt: amount }), [lineId, month, now, budget, entries, wallets]);
  // Its name in a month it brings nothing.
  const name = view?.name ?? Object.values(data.items).flat().find((i) => i.id === lineId)?.name ?? 'Income';

  const came = (view?.received ?? 0) > 0.5;
  const card: BudgetCardView = !view
    ? { tone: 'graphite', label: `Not in ${word}`, figure: 0, rows: [], line: 'Nothing is expected from it this month.', share: null }
    : {
        tone: 'brand',
        label: !came ? 'Still to come' : view.left < -0.5 ? 'Spent more than came in' : 'Left from it',
        figure: came ? Math.abs(view.left) : view.expected,
        rows: [
          { label: 'Planned', value: view.planned },
          { label: 'Spent', value: view.spent },
        ],
        line: null,
        share: null,
      };

  return (
    <div className={`container ${styles.page}`}>
      <PageHead title={name} sub={`What it pays for in ${monthWord(month, true)}`} back={`/budget/income${query}`} backLabel="Back to the income plan" />
      {data.loading ? (
        <div className={styles.loading} aria-label="Loading the income" />
      ) : (
        <div className={styles.columns}>
          <div className={styles.side}>
            <BudgetCard
              card={card}
              picker={
                <MonthPicker
                  month={month}
                  choices={plainChoices(monthChoices(now, data.txs), now)}
                  onChoose={(m) => router.replace(`/budget/income/${encodeURIComponent(lineId)}${m === current ? '' : `?month=${m}`}`, { scroll: false })}
                />
              }
            />
            {view && (
              <dl className={styles.facts}>
                <div>
                  <dt>Expected</dt>
                  <dd>{amount(view.expected)}</dd>
                </div>
                <div>
                  <dt>Received</dt>
                  <dd>{amount(view.received)}</dd>
                </div>
                <div>
                  <dt>{view.notPlanned < -0.5 ? 'Planned over what you expect' : 'Not planned yet'}</dt>
                  <dd>{amount(Math.abs(view.notPlanned))}</dd>
                </div>
                {view.spentOffPlan > 0.5 && (
                  <div>
                    <dt>Spent outside its plan</dt>
                    <dd>{amount(view.spentOffPlan)}</dd>
                  </div>
                )}
              </dl>
            )}
            {view && view.changes.length > 0 && (
              <section aria-labelledby="income-changes">
                <h2 id="income-changes" className={styles.h2}>
                  What was different
                </h2>
                <ul>
                  {view.changes.map((text) => (
                    <li key={text} className={styles.row}>
                      <span className={styles.rowIcon} aria-hidden>
                        <ArrowLeftRight size={18} />
                      </span>
                      <span className={styles.rowText}>{text}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
          {view && (
            <div className={styles.main}>
              <section aria-labelledby="income-uses">
                <h2 id="income-uses" className={styles.h2}>
                  Planned to pay for
                </h2>
                {view.uses.length === 0 ? (
                  <p className={styles.muted}>Nothing in your baskets says it is paid from this income in {word}.</p>
                ) : (
                  <ul>
                    {view.uses.map((u) => (
                      <li key={u.itemId}>
                        <Link href={`/budget/${encodeURIComponent(u.bucketId)}/${encodeURIComponent(u.itemId)}${query}`} className={styles.row}>
                          <span className={styles.rowText}>
                            <span className={styles.rowName}>{u.name}</span>
                            <span className={styles.muted}>{u.basket}</span>
                          </span>
                          <span className={styles.rowFigures}>
                            <span className={styles.rowAmount}>
                              {amount(u.spent)} of {amount(u.planned)}
                            </span>
                            <span className={styles.muted}>{u.left < -0.5 ? `${amount(-u.left)} over` : u.left > 0.5 ? `${amount(u.left)} left` : 'All spent'}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section aria-labelledby="income-payments">
                <h2 id="income-payments" className={styles.h2}>
                  Paid from it
                </h2>
                {view.payments.length === 0 ? (
                  <p className={styles.muted}>Nothing was paid from it in {word}.</p>
                ) : (
                  <ul>
                    {view.payments.map((p) => (
                      <li key={p.id}>
                        <Link href={`/transactions/${encodeURIComponent(p.id)}`} className={styles.row} aria-label={`${p.name}, ${amount(p.amount)} FCFA, ${dayMonthYear(p.date)}`}>
                          <span className={styles.tile}>
                            <span className={styles.tileDay}>{p.date.getDate()}</span>
                            <span className={styles.tileWord}>{WEEKDAY[p.date.getDay()]}</span>
                          </span>
                          <span className={styles.rowText}>
                            <span className={styles.rowName}>{p.name}</span>
                            <span className={styles.muted}>{[walletName(p.walletId), p.asPlanned ? 'as planned' : 'not in its plan'].filter(Boolean).join(', ')}</span>
                          </span>
                          <span className={styles.rowAmount}>{amount(p.amount)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              {view.receipts.length > 0 && (
                <section aria-labelledby="income-receipts">
                  <h2 id="income-receipts" className={styles.h2}>
                    Money that came in
                  </h2>
                  <ul>
                    {view.receipts.map((r) => (
                      <li key={r.id}>
                        <Link href={`/transactions/${encodeURIComponent(r.id)}`} className={styles.row}>
                          <span className={styles.rowText}>
                            <span className={styles.rowName}>{dayMonthYear(r.date)}</span>
                            <span className={styles.muted}>{walletName(r.walletId)}</span>
                          </span>
                          <span className={styles.rowAmount}>{amount(r.amount)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
