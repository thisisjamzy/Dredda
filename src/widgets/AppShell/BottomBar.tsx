'use client';

import { usePathname } from 'next/navigation';
import { motion } from 'motion/react';
import { Plus } from 'lucide-react';
import { PressLink } from '@/src/shared/ui';
import { spring } from '@/src/shared/motion/tokens';
import { bottomBarItems, isActive, newEntryHref } from './navigation';
import styles from './AppShell.module.css';

/** Mobile (under 640): a bar fixed flush to the bottom of the screen, never
 *  floating. Home, Wallets, the plus button, Baskets, Budget. */
export function BottomBar() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className={`${styles.bottomBar} ${styles.mobileOnly}`}>
      <ul className={styles.bottomItems}>
        {bottomBarItems.map((item) =>
          item === 'new' ? (
            <li key="new">
              <PressLink href={newEntryHref} className={styles.plusButton} aria-label="Add entry">
                <Plus size={28} aria-hidden />
              </PressLink>
            </li>
          ) : (
            <li key={item.href}>
              <PressLink href={item.href} className={styles.bottomTab} aria-current={isActive(pathname, item.href) ? 'page' : undefined}>
                {isActive(pathname, item.href) && <motion.span layoutId="bottom-highlight" className={styles.bottomHighlight} transition={spring} />}
                <item.icon size={24} aria-hidden className={styles.bottomIcon} />
                <span className={`text-caption ${styles.bottomLabel}`}>{item.label}</span>
              </PressLink>
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}
