'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { exit, snap } from '@/src/shared/motion/tokens';
import { useIsPhone } from '@/src/shared/lib/useIsPhone';
import { useLatest } from '@/src/shared/lib/useLatest';
import { useScrollLock } from '@/src/shared/lib/useScrollLock';
import { PressButton } from './PressButton';
import styles from './Overlay.module.css';

type Kind = 'dialog' | 'panel';

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Show the title as a heading with a close button (false: the content brings its own). */
  header?: boolean;
  /** The wide one holds a form and a preview side by side (a dialog, or the side panel). */
  wide?: boolean;
  /** Phones: a dialog rises from the bottom (sheet) or fills the screen (page).
   *  The side panel always fills the screen on phones. */
  phone?: 'sheet' | 'page';
  /** Dialogs: near the top of the screen with little padding, so a list that grows never jumps (Search). */
  top?: boolean;
  /** The off-white page behind white cards (Edit transaction). */
  ivory?: boolean;
  children: ReactNode;
};

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

function Overlay({ kind, open, onClose, title, header = true, wide = false, phone = 'sheet', top = false, ivory = false, children }: Props & { kind: Kind }) {
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const isPhone = useIsPhone();
  const close = useLatest(onClose);
  useScrollLock(open);

  // Only when it opens and closes: never on a re-render, or typing would
  // move the focus out of the field and shut the phone keyboard.
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>('[data-autofocus]') ?? box.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab' || !box.current) return;
      const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (items.length === 0) return;
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === items[0]) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        items[0].focus();
      }
    };
    document.addEventListener('keydown', onKey);
    document.documentElement.classList.add(styles.locked);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.documentElement.classList.remove(styles.locked);
      before?.focus();
    };
  }, [open, close]);

  if (typeof document === 'undefined') return null;
  const place = kind === 'panel' ? `${styles.panel} ${wide ? styles.panelWide : ''}` : `${styles.dialog} ${wide ? styles.wide : ''} ${top ? styles.top : ''} ${phone === 'page' ? styles.phonePage : styles.phoneSheet}`;
  // Where it comes in from: the side panel from the right, a phone sheet
  // from the bottom edge, everything else a short rise.
  const hidden = kind === 'panel' ? { opacity: 0, x: '100%' } : isPhone && phone === 'sheet' ? { opacity: 1, y: '100%' } : { opacity: 0, y: 8 };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className={`${styles.layer} ${kind === 'panel' ? styles.layerPanel : ''} ${top ? styles.layerTop : ''}`}>
          <motion.div className={styles.scrim} onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: exit }} transition={snap} />
          <motion.div
            ref={box}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className={`${styles.box} ${place} ${ivory ? styles.ivory : ''}`}
            initial={hidden}
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={{ ...hidden, transition: exit }}
            transition={snap}
          >
            {kind === 'dialog' && phone === 'sheet' && <span className={styles.handle} aria-hidden />}
            {header ? (
              <div className={styles.header}>
                <h2 id={titleId} className={styles.title}>
                  {title}
                </h2>
                <PressButton className={styles.close} aria-label="Close" onClick={onClose}>
                  <X size={20} aria-hidden />
                </PressButton>
              </div>
            ) : (
              <span id={titleId} className="visually-hidden">
                {title}
              </span>
            )}
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** A centred dialog. On phones a sheet from the bottom, or a full page. */
export function Dialog(props: Props) {
  return <Overlay kind="dialog" {...props} />;
}

/** A panel from the right on tablets and computers; the whole screen on phones.
 *  Wide: a form with its preview (Edit transaction), the rail still showing on tablets. */
export function SidePanel(props: Omit<Props, 'phone'>) {
  return <Overlay kind="panel" {...props} />;
}
