'use client';

import { useCallback, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { AnchoredMenu, PressButton } from '@/src/shared/ui';
import { AccountLinks } from './AccountMenu';
import { MenuLinks } from './MenuLinks';
import { homeItem, navGroups } from './navigation';
import styles from './AppShell.module.css';

/** Phone: the menu button a page puts in its own header row. Opens a menu
 *  under the button with every page and the account links. */
export function PhoneMenu() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <div className={styles.anchor}>
      <PressButton className={styles.menuButton} aria-label={open ? 'Close the menu' : 'Open the menu'} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
      </PressButton>
      <AnchoredMenu open={open} onClose={close} align="end" label="Menu">
        <div className={styles.phoneMenu}>
          <MenuLinks group={{ label: 'Home', items: [homeItem] }} onPick={close} />
          {navGroups.map((g) => (
            <div key={g.label}>
              <p className={`text-caption text-muted ${styles.menuGroupLabel}`}>{g.label}</p>
              <MenuLinks group={g} onPick={close} />
            </div>
          ))}
          <div>
            <p className={`text-caption text-muted ${styles.menuGroupLabel}`}>Account</p>
            <AccountLinks onPick={close} />
          </div>
        </div>
      </AnchoredMenu>
    </div>
  );
}
