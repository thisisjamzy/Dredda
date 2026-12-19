'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown, Plus, UserRound } from 'lucide-react';
import { AnchoredMenu, PressButton, PressLink } from '@/src/shared/ui';
import { spring } from '@/src/shared/motion/tokens';
import { Logo } from './Logo';
import { accountGroup, groupFor, homeItem, isActive, navGroups, newEntryHref, type NavGroup } from './navigation';
import styles from './AppShell.module.css';

/** Web (1024 and up): a sticky nav bar with Home and three menus that open
 *  on hover, New entry and the account menu. No drawer. */
export function DesktopNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState<string | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const current = isActive(pathname, homeItem.href) ? homeItem.label : groupFor(pathname);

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
            New entry
          </PressLink>
          <div className={styles.anchor}>
            <PressButton
              className={styles.avatarButton}
              aria-label="Account"
              aria-haspopup="menu"
              aria-expanded={open === 'Account'}
              onClick={() => setOpen(open === 'Account' ? null : 'Account')}
            >
              <UserRound size={20} aria-hidden />
            </PressButton>
            <AnchoredMenu open={open === 'Account'} onClose={close} align="end" label="Account">
              <MenuLinks group={accountGroup} onPick={close} />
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

export function MenuLinks({ group, onPick, withHints = false }: { group: NavGroup; onPick: () => void; withHints?: boolean }) {
  return (
    <ul className={styles.menuList}>
      {group.items.map(({ label, href, icon: Icon, hint }) => (
        <li key={href}>
          <Link href={href} role="menuitem" className={styles.menuLink} onClick={onPick}>
            <span className={styles.menuIcon}>
              <Icon size={20} aria-hidden />
            </span>
            <span className={styles.menuText}>
              <span className="text-label">{label}</span>
              {withHints && hint && <span className="text-caption text-muted">{hint}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
