'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useState } from 'react';
import { Bell, Menu, Search, X } from 'lucide-react';
import { AnchoredMenu, PressButton } from '@/src/shared/ui';
import { AccountLinks } from './AccountMenu';
import { useMenuFigures } from './MenuFigures';
import { MenuLinks } from './MenuLinks';
import { PersonRow } from './PersonRow';
import { appGroup, homeItem, navGroups } from './navigation';
import { useNotificationsPanel } from './notifications';
import { useOpenSearch } from './search';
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
      <AnchoredMenu open={open} onClose={close} align="end" label="Menu" lock>
        <MenuBody close={close} />
      </AnchoredMenu>
    </div>
  );
}

/** Mounted only while the menu is open, so its figures are read then. */
function MenuBody({ close }: { close: () => void }) {
  const pathname = usePathname();
  const figures = useMenuFigures();
  const openSearch = useOpenSearch();
  const notifications = useNotificationsPanel();
  return (
    <div className={styles.phoneMenu}>
      <PersonRow onPick={close} />
      <MenuLinks group={{ label: 'Home', items: [homeItem] }} onPick={close} pathname={pathname} />
      <button
        type="button"
        role="menuitem"
        className={styles.menuLink}
        onClick={() => {
          close();
          openSearch();
        }}
      >
        <span className={styles.menuIcon}>
          <Search size={20} aria-hidden />
        </span>
        <span className="text-label">Search</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className={styles.menuLink}
        onClick={() => {
          close();
          notifications.open();
        }}
      >
        <span className={styles.menuIcon}>
          <Bell size={20} aria-hidden />
        </span>
        <span className="text-label">
          Notifications
          {notifications.unread > 0 && <span className="text-muted">{` (${notifications.unread} unread)`}</span>}
        </span>
      </button>
      {navGroups.map((g) => (
        <div key={g.label}>
          <p className={`text-caption text-muted ${styles.menuGroupLabel}`}>{g.label}</p>
          <MenuLinks group={g} onPick={close} pathname={pathname} figures={figures} />
        </div>
      ))}
      <div>
        <p className={`text-caption text-muted ${styles.menuGroupLabel}`}>{appGroup.label}</p>
        <AccountLinks onPick={close} group={appGroup} pathname={pathname} />
      </div>
    </div>
  );
}
