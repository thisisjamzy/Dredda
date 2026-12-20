'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Menu, X } from 'lucide-react';
import { InstallButton } from '@/src/features/InstallApp';
import { headerTurn } from '@/src/shared/motion/tokens';
import { AnchoredMenu, PressButton, PressLink } from '@/src/shared/ui';
import { sectionLinks } from '../content';
import styles from '../Landing.module.css';

/** Clear at the top of the hero, black while it scrolls over the hero's
 *  black, white once the black has gone. */
type Look = 'clear' | 'black' | 'white';

function useLook(): Look {
  const [look, setLook] = useState<Look>('clear');
  useEffect(() => {
    const read = () => {
      const black = document.querySelector('[data-hero-black]');
      const bar = document.querySelector('[data-landing-bar]');
      if (!black || !bar) return;
      if (black.getBoundingClientRect().bottom <= bar.getBoundingClientRect().height) setLook('white');
      else setLook(window.scrollY > 8 ? 'black' : 'clear');
    };
    read();
    window.addEventListener('scroll', read, { passive: true });
    window.addEventListener('resize', read);
    return () => {
      window.removeEventListener('scroll', read);
      window.removeEventListener('resize', read);
    };
  }, []);
  return look;
}

/** The landing page's own bar. Web shows the section links, Sign in and
 *  Install. Tablet keeps Sign in and Install and moves the links into a
 *  menu; mobile keeps Install and the menu. */
export function LandingNav() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const look = useLook();
  const white = look === 'white';

  return (
    <header className={styles.nav} data-landing-bar>
      <motion.div aria-hidden className={styles.navBlack} initial={false} animate={{ opacity: look === 'clear' ? 0 : 1 }} transition={headerTurn} />
      <motion.div aria-hidden className={styles.navWhite} initial={false} animate={{ opacity: white ? 1 : 0 }} transition={headerTurn} />
      <div className={`container ${styles.navInner} ${white ? styles.navOnWhite : ''}`}>
        <Link href="/" aria-label="Dredda" className={styles.navLogo}>
          <Image src={white ? '/brand/dredda-logo-colour.svg' : '/brand/dredda-logo-white.svg'} alt="" width={135} height={30} priority />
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
          <InstallButton size="md" align="end" tone={white ? 'dark' : 'light'} />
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
