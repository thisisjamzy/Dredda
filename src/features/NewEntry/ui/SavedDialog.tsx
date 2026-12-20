'use client';

import { Check } from 'lucide-react';
import { Button, Dialog } from '@/src/shared/ui';
import styles from '../NewEntry.module.css';

type Props = {
  open: boolean;
  title: string;
  lead: string;
  onAnother: () => void;
  onDone: () => void;
};

/** "Expense saved": what was recorded and what the wallet now holds. */
export function SavedDialog({ open, title, lead, onAnother, onDone }: Props) {
  return (
    <Dialog open={open} onClose={onDone} title={title} header={false}>
      <div className={styles.saved}>
        <span className={styles.savedIcon} aria-hidden>
          <Check size={22} />
        </span>
        <h2 className={styles.savedTitle}>{title}</h2>
        <p className={styles.savedLead}>{lead}</p>
        <div className={styles.savedActions}>
          <Button variant="secondary" onClick={onAnother}>
            Add another
          </Button>
          <Button onClick={onDone}>Done</Button>
        </div>
      </div>
    </Dialog>
  );
}
