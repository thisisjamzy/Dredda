'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, Menu, PanelLeft, Search } from 'lucide-react';
import { PressButton, PressLink } from '@/src/shared/ui';
import { exit, snap } from '@/src/shared/motion/tokens';
import { AccountButton } from './AccountButton';
import { Logo } from './Logo';
import { addItem, homeItem, isActive, navGroups, settingsItem, type NavItem } from './navigation';
import { useNotificationsPanel } from './notifications';
import { searchKeys, useOpenSearch } from './search';
import { useNavOpen } from './useNavOpen';
import styles from './SideNav.module.css';
import { useScrollLock } from '@/src/shared/lib/useScrollLock';

/** Tablet and web (640 and up): the navigation down the left side. The full
 *  drawer on wide screens, or a rail of icons; where there is no room the
 *  drawer slides over the page (design page Home, 9 Navigation drawer). */
export function SideNav() {
  const [nav, setNav] = useNavOpen();
  const [over, setOver] = useState(false);
  const pathname = usePathname();
  const full = nav === 'full';

  // Opening a page puts the sliding drawer away, and so does more room.
  const [shownFor, setShownFor] = useState(pathname);
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setOver(false);
  }
  if (over && nav !== 'over') setOver(false);

  return (
    <>
      <aside className={`${styles.side} ${full ? styles.full : styles.rail}`}>
        <Column full={full} onToggle={() => (nav === 'over' ? setOver(true) : setNav(!full))} open={full || over} />
      </aside>
      <AnimatePresence>{over && <Drawer key="drawer" onClose={() => setOver(false)} />}</AnimatePresence>
    </>
  );
}

/** The drawer over the page. Keeps the keyboard inside until it closes. */
function Drawer({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useScrollLock(true);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const items = () => [...(ref.current?.querySelectorAll<HTMLElement>('a[href], button') ?? [])];
    items()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab') return;
      const all = items();
      const edge = e.shiftKey ? all[0] : all[all.length - 1];
      if (document.activeElement !== edge) return;
      e.preventDefault();
      (e.shiftKey ? all[all.length - 1] : all[0])?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus();
    };
    // Only when it opens and closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className={styles.layer}>
      <motion.div className={styles.scrim} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: exit }} transition={snap} onClick={onClose} />
      <motion.div ref={ref} role="dialog" aria-modal="true" aria-label="Menu" className={`${styles.over} ${styles.full}`} initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%', transition: exit }} transition={snap}>
        <Column full onToggle={onClose} open />
      </motion.div>
    </div>
  );
}

function Column({ full, onToggle, open }: { full: boolean; onToggle: () => void; open: boolean }) {
  const pathname = usePathname();
  const openSearch = useOpenSearch();
  const row = (item: NavItem) => <Row key={item.href} item={item} full={full} active={isActive(pathname, item.href)} />;
  return (
    <div className={styles.column}>
      <div className={styles.head}>
        {full && <Logo />}
        <PressButton className={styles.toggle} aria-label={full ? 'Close the menu' : 'Open the menu'} title={full ? undefined : 'Open the menu'} aria-expanded={open} onClick={onToggle}>
          {full ? <PanelLeft size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
        </PressButton>
      </div>
      <PressButton className={styles.search} aria-label="Search" title={full ? undefined : 'Search'} aria-keyshortcuts="Control+K Meta+K" onClick={openSearch}>
        <Search size={full ? 16 : 20} aria-hidden />
        {full && (
          <>
            <span className={styles.searchWord}>Search</span>
            <kbd className={styles.key}>{searchKeys()}</kbd>
          </>
        )}
      </PressButton>
      <nav aria-label="Main" className={styles.nav}>
        <ul className={styles.group}>{[homeItem, addItem].map(row)}</ul>
        {navGroups.map((g) => (
          <div key={g.label} className={styles.group}>
            {full && (
              <p className={styles.label} aria-hidden>
                {g.label}
              </p>
            )}
            <ul aria-label={g.label} className={styles.group}>
              {g.items.map(row)}
            </ul>
          </div>
        ))}
      </nav>
      <div className={styles.foot}>
        <ul>
          <NotificationsRow full={full} />
          {row(settingsItem)}
        </ul>
        <AccountButton full={full} />
      </div>
    </div>
  );
}

function Row({ item, full, active }: { item: NavItem; full: boolean; active: boolean }) {
  const Icon = item.icon;
  return (
    <li className={styles.item}>
      <PressLink href={item.href} className={styles.link} aria-current={active ? 'page' : undefined} aria-label={full ? undefined : item.label} title={full ? undefined : item.label}>
        <Icon size={20} aria-hidden className={styles.icon} />
        {full && <span>{item.label}</span>}
      </PressLink>
    </li>
  );
}

function NotificationsRow({ full }: { full: boolean }) {
  const { open, unread } = useNotificationsPanel();
  const label = unread ? `Notifications, ${unread} unread` : 'Notifications';
  return (
    <li className={styles.item}>
      <PressButton className={styles.link} aria-label={full ? undefined : label} title={full ? undefined : label} aria-haspopup="dialog" onClick={open}>
        <span className={styles.bell}>
          <Bell size={20} aria-hidden className={styles.icon} />
          {unread > 0 && <span className={styles.unread} aria-hidden />}
        </span>
        {full && <span>Notifications</span>}
        {full && unread > 0 && <span className="visually-hidden">, {unread} unread</span>}
      </PressButton>
    </li>
  );
}
