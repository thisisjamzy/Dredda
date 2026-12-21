import { UserRound } from 'lucide-react';
import type { AvatarId } from '../api/profile';
import styles from './Avatar.module.css';

/** The person's chosen avatar, or a plain figure until one is chosen. */
export function Avatar({ id, size = 'md', className }: { id: AvatarId | null; size?: 'sm' | 'md' | 'lg' | 'fill'; className?: string }) {
  return (
    <span className={`${styles.avatar} ${styles[size]} ${className ?? ''}`} aria-hidden>
      {id ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/avatars/${id}.svg`} alt="" className={styles.art} />
      ) : (
        <UserRound size={size === 'lg' ? 28 : 20} />
      )}
    </span>
  );
}
