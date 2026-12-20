'use client';

import { Avatar, usePerson, useProfile } from '@/src/entities/Session';
import { PressLink } from '@/src/shared/ui';
import styles from './AppShell.module.css';

/** Who is signed in, opening their profile. */
export function PersonRow({ onPick }: { onPick: () => void }) {
  const { name } = usePerson();
  const { avatar } = useProfile();
  return (
    <PressLink href="/settings/profile" className={styles.person} onClick={onPick}>
      <Avatar id={avatar} className={styles.personIcon} />
      <span className={styles.menuText}>
        <span className={styles.personName}>{name || 'Your account'}</span>
        <span className={`text-caption text-muted ${styles.personNote}`}>See your profile</span>
      </span>
    </PressLink>
  );
}
