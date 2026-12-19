import Link from 'next/link';
import type { NavGroup } from './navigation';
import styles from './AppShell.module.css';

export function MenuLinks({ group, onPick, withHints = false }: { group: NavGroup; onPick: () => void; withHints?: boolean }) {
  return (
    <ul className={styles.menuList}>
      {group.items.map(({ label, href, icon: Icon, hint }) => (
        <li key={href}>
          <Link href={href} role="menuitem" className={styles.menuLink} onClick={onPick}>
            <span className={styles.menuIcon}>
              <Icon size={20} aria-hidden />
            </span>
            <span className={styles.menuText}>
              <span className="text-label">{label}</span>
              {withHints && hint && <span className="text-caption text-muted">{hint}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
