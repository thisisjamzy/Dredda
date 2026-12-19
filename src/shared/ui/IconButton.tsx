'use client';

import { forwardRef, type ComponentPropsWithoutRef } from 'react';
import type { LucideIcon } from 'lucide-react';
import { PressButton } from './PressButton';
import styles from './IconButton.module.css';

type Props = Omit<ComponentPropsWithoutRef<typeof PressButton>, 'children'> & {
  icon: LucideIcon;
  /** The button's name, read out and shown on hover. */
  label: string;
  /** tonal is grey, accent is red (the add button), active is pale red (a sort or filter is on). */
  tone?: 'tonal' | 'accent' | 'active' | 'plain';
  /** A small red count, such as how many filters are on. */
  badge?: number;
  size?: 'md' | 'lg';
};

/** A round icon button for a page's title row. */
export const IconButton = forwardRef<HTMLButtonElement, Props>(function IconButton({ icon: Icon, label, tone = 'tonal', badge = 0, size = 'lg', className, ...props }, ref) {
  return (
    <PressButton ref={ref} aria-label={badge ? `${label}, ${badge} on` : label} title={label} className={`${styles.button} ${styles[tone]} ${styles[size]} ${className ?? ''}`} {...props}>
      <Icon size={20} aria-hidden />
      {badge > 0 && (
        <span className={styles.badge} aria-hidden>
          {badge}
        </span>
      )}
    </PressButton>
  );
});
