'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { dayMarks, useMonthItems, type HomeItem } from '@/src/entities/Money';
import { MonthCalendar } from '@/src/shared/ui';
import styles from './HomeSections.module.css';

/** This month's payments as a month grid. The arrows look at other
 *  months, read from their own budgets. */
export function PaymentsCalendar({ items, today }: { items: HomeItem[]; today: Date }) {
  const [offset, setOffset] = useState(0);
  const shown = new Date(today.getFullYear(), today.getMonth() + offset, 1);
  const other = useMonthItems(offset === 0 ? null : monthKeyOf(shown));
  const marks = useMemo(() => dayMarks(offset === 0 ? items : other), [offset, items, other]);

  return (
    <section aria-labelledby="calendar-title">
      <div className={styles.sectionHead}>
        <h2 id="calendar-title" className={styles.h2}>
          Payments calendar
        </h2>
        <Link href="/payments" className={styles.headLink}>
          Open
        </Link>
      </div>
      <MonthCalendar year={shown.getFullYear()} month={shown.getMonth()} today={today} marks={marks} onMonth={(d) => setOffset((o) => o + d)} />
    </section>
  );
}
