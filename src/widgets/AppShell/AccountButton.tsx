'use client';

import { useCallback, useState } from 'react';
import { ChevronUp, UserRound } from 'lucide-react';
import { motion } from 'motion/react';
import { usePerson } from '@/src/entities/Session';
import { spring } from '@/src/shared/motion/tokens';
import { AnchoredMenu, PressButton } from '@/src/shared/ui';
import { AccountLinks } from './AccountMenu';
import styles from './SideNav.module.css';

/** Who is signed in, at the foot of the navigation. Its menu opens upwards. */
export function AccountButton({ full }: { full: boolean }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const { name, email } = usePerson();
  const shown = name || 'Account';
  return (
    <div className={styles.account}>
      <PressButton className={styles.person} aria-label={`Account, ${shown}`} title={full ? undefined : shown} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className={styles.avatar}>
          <UserRound size={20} aria-hidden />
        </span>
        {full && (
          <>
            <span className={styles.who}>
              <span>{shown}</span>
              {email && <span className={styles.email}>{email}</span>}
            </span>
            <motion.span className={styles.chevron} animate={{ rotate: open ? 180 : 0 }} transition={spring}>
              <ChevronUp size={18} aria-hidden />
            </motion.span>
          </>
        )}
      </PressButton>
      <AnchoredMenu open={open} onClose={close} up label="Account" className={styles.accountMenu}>
        <AccountLinks onPick={close} />
      </AnchoredMenu>
    </div>
  );
}
