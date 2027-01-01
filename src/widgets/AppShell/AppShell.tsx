'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useHideOnOpen, useNotificationInbox, useNotificationsRunner } from '@/src/entities/Money';
import { DeletedToast } from '@/src/features/DeleteEntries';
import { SearchDialog } from '@/src/features/Search';
import { BalanceWarning } from './BalanceWarning';
import { BottomBar } from './BottomBar';
import { CurrencyScope } from './CurrencyBanner';
import { allPages, newEntryHref } from './navigation';
import { NotificationsContext } from './notifications';
import { NotificationsPanel } from './NotificationsPanel';
import { SearchContext, searchKeys } from './search';
import { SideNav } from './SideNav';
import styles from './AppShell.module.css';

/** The signed-in frame around every page: the navigation down the side from
 *  640 up, the bottom bar on phones, Search and the notifications over any of them. */
export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [searching, setSearching] = useState(false);
  const openSearch = useCallback(() => setSearching(true), []);
  const closeSearch = useCallback(() => setSearching(false), []);
  useHideOnOpen();
  useNotificationsRunner();
  const inbox = useNotificationInbox();
  const [notifying, setNotifying] = useState(false);
  const openNotifications = useCallback(() => setNotifying(true), []);
  const closeNotifications = useCallback(() => setNotifying(false), []);
  const notifications = useMemo(() => ({ open: openNotifications, unread: inbox.unread }), [openNotifications, inbox.unread]);

  // Ctrl K or Command K opens Search; N starts a new entry.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.shiftKey || e.isComposing) return;
      const key = e.key.toLowerCase();
      // Another dialog may hold something half written: leave it be.
      const busy = document.querySelector('[aria-modal="true"]') !== null;
      if (key === 'k' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        setSearching((on) => (on ? false : !busy));
        return;
      }
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"], [role="listbox"]');
      if (key === 'n' && !e.ctrlKey && !e.metaKey && !busy && !typing) router.push(newEntryHref);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [router]);

  return (
    <SearchContext.Provider value={openSearch}>
      <NotificationsContext.Provider value={notifications}>
      <div className={styles.shell}>
        <a href="#content" className={styles.skipLink}>
          Skip to content
        </a>
        <SideNav />
        <main id="content" className={styles.main}>
          <BalanceWarning />
          <CurrencyScope>{children}</CurrencyScope>
        </main>
        <BottomBar />
      </div>
      <DeletedToast />
      <SearchDialog open={searching} onClose={closeSearch} pages={allPages} keys={searchKeys()} />
      <NotificationsPanel open={notifying} onClose={closeNotifications} inbox={inbox} />
      </NotificationsContext.Provider>
    </SearchContext.Provider>
  );
}
