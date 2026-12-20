'use client';

import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { signOut } from '@/src/entities/Session';
import { MenuLinks } from './MenuLinks';
import { accountGroup, type NavGroup } from './navigation';
import styles from './AppShell.module.css';

/** The account links and Sign out, for every account menu. */
export function AccountLinks({ onPick, group = accountGroup, pathname }: { onPick: () => void; group?: NavGroup; pathname?: string }) {
  const router = useRouter();
  return (
    <>
      <MenuLinks group={group} onPick={onPick} pathname={pathname} />
      <button
        type="button"
        role="menuitem"
        className={`${styles.menuLink} ${styles.menuPlain} ${styles.signOut}`}
        onClick={async () => {
          onPick();
          await signOut();
          router.replace('/sign-in');
        }}
      >
        <span className={styles.menuIcon}>
          <LogOut size={20} aria-hidden />
        </span>
        <span className="text-label">Sign out</span>
      </button>
    </>
  );
}
