'use client';

import type { ReactNode } from 'react';
import { ArrowLeft, type LucideIcon } from 'lucide-react';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { monthWord, type MonthChoice } from '@/src/entities/Money';
import { PressButton, PressLink } from '@/src/shared/ui';
import menu from './Budget.module.css';
import styles from './Pages.module.css';

/** One row of a menu: an icon, what it does, and a short note. Opens a page or does something. */
export function MenuRow({ icon: Icon, title, note, href, onClick }: { icon: LucideIcon; title: string; note?: string; href?: string; onClick?: () => void }) {
  const inside = (
    <>
      <Icon size={18} aria-hidden className={menu.red} />
      <span className={menu.menuText}>
        <span>{title}</span>
        {note && <span className={menu.menuNote}>{note}</span>}
      </span>
    </>
  );
  return href ? (
    <PressLink role="menuitem" href={href} className={menu.menuItem}>
      {inside}
    </PressLink>
  ) : (
    <PressButton role="menuitem" className={menu.menuItem} onClick={onClick}>
      {inside}
    </PressButton>
  );
}

/** Back, the title with its buttons on one row, and a line under it. */
export function PageHead({ title, sub, back, backLabel, tools }: { title: string; sub?: string; back: string; backLabel: string; tools?: ReactNode }) {
  return (
    <header className={styles.header}>
      <div className={styles.titleRow}>
        <PressLink href={back} className={styles.back} aria-label={backLabel}>
          <ArrowLeft size={20} aria-hidden />
        </PressLink>
        <h1 className={styles.h1}>{title}</h1>
        {tools}
      </div>
      {sub && <p className={styles.sub}>{sub}</p>}
    </header>
  );
}

/** The months a page's picker offers, with how far each is from now. */
export function plainChoices(choices: MonthChoice[], now: Date, months: (m: string) => boolean = () => true): MonthChoice[] {
  const current = monthKeyOf(now);
  return choices.filter((c) => months(c.month)).map((c) => ({ ...c, label: monthWord(c.month, true), line: c.month === current ? 'This month' : c.month > current ? 'Next month' : 'Past month' }));
}
