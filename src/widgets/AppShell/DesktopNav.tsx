'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown, Plus, UserRound } from 'lucide-react';
import { usePerson } from '@/src/entities/Session';
import { AnchoredMenu, PressButton, PressLink } from '@/src/shared/ui';
import { spring } from '@/src/shared/motion/tokens';
import { AccountLinks } from './AccountMenu';
import { Logo } from './Logo';
import { MenuLinks } from './MenuLinks';
import { PersonRow } from './PersonRow';
import { groupFor, homeItem, isActive, navGroups, newEntryHref, type NavGroup } from './navigation';
import styles from './AppShell.module.css';

/** Web (1024 and up): a sticky nav bar with Home and three menus that open
 *  on hover, Add entry and the account menu. No drawer. */
export function DesktopNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState<string | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const current = isActive(pathname, homeItem.href) ? homeItem.label : groupFor(pathname);
  const person = usePerson();
  const name = person.name || 'Account';

  return (
    <header className={`${styles.navBar} ${styles.desktopOnly}`}>
      <div className={styles.navInner}>
        <Logo />
        <nav aria-label="Main" className={styles.navItems}>
          <NavTab label={homeItem.label} active={current === homeItem.label} href={homeItem.href} />
          {navGroups.map((g) => (
            <HoverMenu key={g.label} group={g} active={current === g.label} open={open === g.label} setOpen={setOpen} close={close} />
          ))}
        </nav>
        <div className={styles.navActions}>
          <PressLink href={newEntryHref} className={styles.primaryButton}>
            <Plus size={20} aria-hidden />
            Add entry
          </PressLink>
          <div className={styles.anchor}>
            <PressButton
              className={styles.accountButton}
              aria-label={`Account, ${name}`}
              aria-haspopup="menu"
              aria-expanded={open === 'Account'}
              onClick={() => setOpen(open === 'Account' ? null : 'Account')}
            >
              <span className={styles.avatarDot}>
                <UserRound size={18} aria-hidden />
              </span>
              <span className={styles.accountName}>{name}</span>
              <ChevronDown size={16} aria-hidden />
            </PressButton>
            <AnchoredMenu open={open === 'Account'} onClose={close} align="end" label="Account">
              <PersonRow onPick={close} note={person.email} />
              <AccountLinks onPick={close} />
            </AnchoredMenu>
          </div>
        </div>
      </div>
    </header>
  );
}

function NavTab({ label, href, active }: { label: string; href: string; active: boolean }) {
  return (
    <PressLink href={href} className={styles.navTab} aria-current={active ? 'page' : undefined}>
      {active && <motion.span layoutId="nav-highlight" className={styles.navHighlight} transition={spring} />}
      <span className={styles.navLabel}>{label}</span>
    </PressLink>
  );
}

function HoverMenu({
  group,
  active,
  open,
  setOpen,
  close,
}: {
  group: NavGroup;
  active: boolean;
  open: boolean;
  setOpen: (label: string | null) => void;
  close: () => void;
}) {
  return (
    <div className={styles.anchor} onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(group.label)} onPointerLeave={(e) => e.pointerType === 'mouse' && close()}>
      <PressButton
        className={styles.navTab}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(open ? null : group.label)}
      >
        {active && <motion.span layoutId="nav-highlight" className={styles.navHighlight} transition={spring} />}
        <span className={styles.navLabel}>
          {group.label}
          <ChevronDown size={16} aria-hidden />
        </span>
      </PressButton>
      <AnchoredMenu open={open} onClose={close} label={group.label}>
        <MenuLinks group={group} onPick={close} withHints />
      </AnchoredMenu>
    </div>
  );
}
