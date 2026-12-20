'use client';

import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Button } from './Button';
import { Dialog } from './Overlay';
import styles from './ConfirmDialog.module.css';

type Props = {
  open: boolean;
  onClose: () => void;
  icon: LucideIcon;
  title: string;
  lead?: ReactNode;
  children?: ReactNode;
  cancelLabel: string;
  confirmLabel: string;
  /** Red for a choice the design marks in red (Block money), black otherwise. */
  tone?: 'primary' | 'accent';
  busy?: boolean;
  /** Shown in black: red never means an error. */
  error?: string | null;
  onConfirm: () => void;
};

/** Asks before something that changes money: a badge, the question, what
 *  changes, then Cancel and the action. A sheet from the bottom on phones. */
export function ConfirmDialog({ open, onClose, icon: Icon, title, lead, children, cancelLabel, confirmLabel, tone = 'primary', busy = false, error, onConfirm }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title={title} header={false}>
      <div className={styles.body}>
        <span className={styles.badge} aria-hidden>
          <Icon size={22} />
        </span>
        <h2 className={styles.title}>{title}</h2>
        {lead && <div className={styles.lead}>{lead}</div>}
        {children}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'accent' ? 'accent' : 'primary'} className={styles.confirm} onClick={onConfirm} disabled={busy}>
            {busy ? 'One moment...' : confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
