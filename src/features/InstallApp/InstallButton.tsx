'use client';

import Image from 'next/image';
import { useId } from 'react';
import { motion } from 'motion/react';
import { ArrowDownToLine } from 'lucide-react';
import { nudge, nudgeTransition } from '@/src/shared/motion/tokens';
import { AnchoredMenu, PressButton, PressLink } from '@/src/shared/ui';
import { useInstall } from './InstallProvider';
import styles from './InstallButton.module.css';

type Props = {
  /** dark: black pill. light: white pill on black. accent: red pill. */
  tone?: 'dark' | 'light' | 'accent';
  size?: 'md' | 'lg';
  /** Fill the width on small screens. */
  block?: boolean;
  align?: 'start' | 'end';
  /** Where the button goes when there is no install pop-up to show. */
  fallbackHref?: string;
};

/** Install Dredda. The pop-up opens under the button that was pressed,
 *  never as a sheet. Once installed, it reads Open Dredda. */
export function InstallButton({ tone = 'dark', size = 'lg', block = false, align = 'start', fallbackHref = '#install' }: Props) {
  const { kind, install, openId, setOpenId } = useInstall();
  const id = useId();
  const open = openId === id;
  const className = `${styles.button} ${styles[tone]} ${styles[size]} ${block ? styles.block : ''}`;

  if (kind === 'installed') {
    return (
      <PressLink href="/home" className={className}>
        Open Dredda
      </PressLink>
    );
  }

  if (kind === 'manual') {
    return (
      <PressLink href={fallbackHref} className={className}>
        <InstallArrow />
        Install Dredda
      </PressLink>
    );
  }

  const close = () => setOpenId(null);

  return (
    <div className={`${styles.anchor} ${block ? styles.block : ''}`}>
      <PressButton className={className} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpenId(open ? null : id)}>
        <InstallArrow />
        Install Dredda
      </PressButton>
      <AnchoredMenu open={open} onClose={close} align={align} label="Install Dredda" role="dialog" className={align === 'end' ? styles.besideMenu : block ? styles.underButton : undefined}>
        {kind === 'prompt' && (
          <div className={styles.panel}>
            <div className={styles.appRow}>
              <span className={styles.appIcon}>
                <Image src="/brand/dredda-mark-colour.svg" alt="" width={28} height={28} />
              </span>
              <span>
                <span className={styles.appName}>Install Dredda</span>
                <span className="text-caption text-muted">Dredda, from your browser</span>
              </span>
            </div>
            <p className="text-body-sm text-muted">Opens in its own window, starts from your home screen and updates itself.</p>
            <div className={styles.actions}>
              <PressButton className={styles.secondary} onClick={close}>
                Not now
              </PressButton>
              <PressButton
                className={styles.primary}
                onClick={async () => {
                  close();
                  await install();
                }}
              >
                Install
              </PressButton>
            </div>
          </div>
        )}
        {(kind === 'ios' || kind === 'macSafari') && (
          <div className={styles.panel}>
            <p className={styles.appName}>{kind === 'ios' ? 'Add Dredda to your Home Screen' : 'Add Dredda to your Dock'}</p>
            <ol className={styles.steps}>
              {(kind === 'ios'
                ? ['Tap Share in the Safari toolbar.', 'Choose Add to Home Screen.', 'Tap Add. Dredda appears on your Home Screen.']
                : ['In Safari, open the File menu.', 'Choose Add to Dock.', 'Click Add. Dredda opens from your Dock.']
              ).map((step, i) => (
                <li key={step}>
                  <span className={styles.stepNumber}>{i + 1}</span>
                  <span className="text-body-sm">{step}</span>
                </li>
              ))}
            </ol>
            <PressButton className={styles.secondaryBlock} onClick={close}>
              Got it
            </PressButton>
          </div>
        )}
      </AnchoredMenu>
    </div>
  );
}

/** The arrow nudges down once when the button first shows. */
function InstallArrow() {
  return (
    <motion.span className={styles.arrow} initial={false} whileInView={nudge} viewport={{ once: true }} transition={nudgeTransition} aria-hidden>
      <ArrowDownToLine size={18} />
    </motion.span>
  );
}
