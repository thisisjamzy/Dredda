'use client';

import { UserRound } from 'lucide-react';
import { usePerson } from '@/src/entities/Session';
import { PressLink } from '@/src/shared/ui';
import styles from './AppShell.module.css';

/** Who is signed in, opening their profile. */
export function PersonRow({ onPick, note }: { onPick: () => void; note?: string }) {
  const { name } = usePerson();
  return (
    <PressLink href="/profile" className={styles.person} onClick={onPick}>
      <span className={styles.personIcon}>
        <UserRound size={22} aria-hidden />
      </span>
      <span className={styles.menuText}>
        <span className={styles.personName}>{name || 'Your account'}</span>
        <span className={`text-caption text-muted ${styles.personNote}`}>{note || 'See your profile'}</span>
      </span>
    </PressLink>
  );
}
