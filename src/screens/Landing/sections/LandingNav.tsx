'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { InstallButton } from '@/src/features/InstallApp';
import { AnchoredMenu, PressButton, PressLink } from '@/src/shared/ui';
import { sectionLinks } from '../content';
import styles from '../Landing.module.css';

/** The landing page's own bar. Web shows the section links, Sign in and
 *  Install. Tablet keeps Sign in and Install and moves the links into a
 *  menu; mobile keeps Install and the menu. */
export function LandingNav() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <header className={styles.nav}>
      <div className={`container ${styles.navInner}`}>
        <Link href="/" aria-label="Dredda" className={styles.navLogo}>
          <Image src="/brand/dredda-logo-colour.svg" alt="" width={144} height={32} priority />
        </Link>
        <nav aria-label="Sections" className={styles.navLinks}>
          {sectionLinks.map((l) => (
            <a key={l.href} href={l.href} className={styles.navLink}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className={styles.navActions}>
          <PressLink href="/sign-in" className={`${styles.outlineButton} ${styles.signIn}`}>
            Sign in
          </PressLink>
          <InstallButton size="md" align="end" />
          <div className={`${styles.anchor} ${styles.menuOnly}`}>
            <PressButton className={styles.menuButton} aria-label={open ? 'Close the menu' : 'Open the menu'} aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(!open)}>
              {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
            </PressButton>
            <AnchoredMenu open={open} onClose={close} align="end" label="Sections">
              <ul className={styles.menuList}>
                {[...sectionLinks, { label: 'Sign in', href: '/sign-in' }].map((l) => (
                  <li key={l.href}>
                    <a href={l.href} role="menuitem" className={styles.menuLink} onClick={close}>
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            </AnchoredMenu>
          </div>
        </div>
      </div>
    </header>
  );
}
