'use client';

import type { ReactNode } from 'react';
import { ArrowLeft, type LucideIcon } from 'lucide-react';
import { PressButton, PressLink } from '@/src/shared/ui';
import styles from './PageHead.module.css';

/** One row of a menu: an icon, what it does, and a short note. Opens a page or does something. */
export function MenuRow({ icon: Icon, title, note, href, onClick }: { icon: LucideIcon; title: string; note?: string; href?: string; onClick?: () => void }) {
  const inside = (
    <>
      <Icon size={18} aria-hidden className={styles.red} />
      <span className={styles.menuText}>
        <span>{title}</span>
        {note && <span className={styles.menuNote}>{note}</span>}
      </span>
    </>
  );
  return href ? (
    <PressLink role="menuitem" href={href} className={styles.menuItem}>
      {inside}
    </PressLink>
  ) : (
    <PressButton role="menuitem" className={styles.menuItem} onClick={onClick}>
      {inside}
    </PressButton>
  );
}

/** Back, the title with its buttons on one row, and a line under it. */
export function PageHead({ title, sub, back, backLabel, tools, main = false }: { title: string; sub?: string; back: string; backLabel: string; tools?: ReactNode; /** Opened from the menu itself: the back arrow is for phones only. */ main?: boolean }) {
  return (
    <header className={`${styles.header} ${main ? styles.main : ''}`}>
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
