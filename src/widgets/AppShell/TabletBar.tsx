'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { LogOut, Menu, Plus, X } from 'lucide-react';
import { signOut } from '@/src/entities/Session';
import { PressButton, PressLink } from '@/src/shared/ui';
import { exit, snap } from '@/src/shared/motion/tokens';
import { Logo } from './Logo';
import { useMenuFigures } from './MenuFigures';
import { PersonRow } from './PersonRow';
import { appGroup, homeItem, isActive, navGroups, newEntryHref } from './navigation';
import styles from './AppShell.module.css';

/** Tablet (640 to 1023): a sticky top bar with a hamburger that opens the
 *  drawer from the left. */
export function TabletBar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // Close the drawer whenever the page changes.
  const [shownFor, setShownFor] = useState(pathname);
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <header className={`${styles.topBar} ${styles.tabletOnly}`}>
        <PressButton className={styles.iconButton} aria-label="Open the menu" aria-expanded={open} onClick={() => setOpen(true)}>
          <Menu size={24} aria-hidden />
        </PressButton>
        <Logo />
        <PressLink href={newEntryHref} className={styles.iconButtonPrimary} aria-label="Add entry">
          <Plus size={24} aria-hidden />
        </PressLink>
      </header>
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              className={`${styles.scrim} ${styles.tabletOnly}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: exit }}
              transition={snap}
              onClick={() => setOpen(false)}
            />
            <motion.nav
              aria-label="Main"
              className={`${styles.drawer} ${styles.tabletOnly}`}
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%', transition: exit }}
              transition={snap}
            >
              <div className={styles.drawerHead}>
                <Logo />
                <PressButton className={styles.iconButton} aria-label="Close the menu" onClick={() => setOpen(false)}>
                  <X size={24} aria-hidden />
                </PressButton>
              </div>
              <DrawerLinks pathname={pathname} close={() => setOpen(false)} />
            </motion.nav>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

function SignOutButton() {
  const router = useRouter();
  return (
    <PressButton
      className={styles.iconButton}
      aria-label="Sign out"
      onClick={async () => {
        await signOut();
        router.replace('/sign-in');
      }}
    >
      <LogOut size={20} aria-hidden />
    </PressButton>
  );
}

/** Mounted only while the drawer is open, so its figures are read then. */
function DrawerLinks({ pathname, close }: { pathname: string; close: () => void }) {
  const figures = useMenuFigures();
  const groups = [{ label: '', items: [homeItem] }, ...navGroups, appGroup];
  return (
    <div className={styles.drawerGroups}>
      {groups.map((g) => (
        <div key={g.label || 'home'}>
          {g.label && <p className={`text-caption text-muted ${styles.drawerGroupLabel}`}>{g.label}</p>}
          <ul>
            {g.items.map(({ label, href, icon: Icon }) => (
              <li key={href}>
                <Link href={href} className={styles.drawerLink} aria-current={isActive(pathname, href) ? 'page' : undefined} onClick={close}>
                  <Icon size={20} aria-hidden className={styles.drawerIcon} />
                  <span className="text-label">{label}</span>
                  {figures[href] != null && <span className={styles.menuFigure}>{figures[href]}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className={styles.drawerFoot}>
        <PersonRow onPick={close} />
        <SignOutButton />
      </div>
    </div>
  );
}
