import Link from 'next/link';
import type { ReactNode } from 'react';
import { isActive, type NavGroup } from './navigation';
import styles from './AppShell.module.css';

type Props = {
  group: NavGroup;
  onPick: () => void;
  withHints?: boolean;
  /** The page on screen, to mark its row. */
  pathname?: string;
  /** A figure at the end of a row, by address. */
  figures?: Record<string, ReactNode>;
};

export function MenuLinks({ group, onPick, withHints = false, pathname, figures }: Props) {
  return (
    <ul className={styles.menuList}>
      {group.items.map(({ label, href, icon: Icon, hint }) => (
        <li key={href}>
          <Link href={href} role="menuitem" className={`${styles.menuLink} ${withHints ? '' : styles.menuPlain}`} aria-current={pathname && isActive(pathname, href) ? 'page' : undefined} onClick={onPick}>
            <span className={styles.menuIcon}>
              <Icon size={20} aria-hidden />
            </span>
            <span className={styles.menuText}>
              <span className="text-label">{label}</span>
              {withHints && hint && <span className="text-caption text-muted">{hint}</span>}
            </span>
            {figures?.[href] != null && <span className={styles.menuFigure}>{figures[href]}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
