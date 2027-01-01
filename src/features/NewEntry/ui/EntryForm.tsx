'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ENTRY_TITLE, entryProblem, isLending, saveLabel, summaryOf, type EntryDraft, type EntryLookups, type EntryType } from '@/src/entities/Money';
import { menuEnter, menuFrom, snap, exit } from '@/src/shared/motion/tokens';
import { Button, PressButton } from '@/src/shared/ui';
import { useIsPhone } from '@/src/shared/lib/useIsPhone';
import { AmountCard } from './AmountCard';
import { WideEntryForm } from './WideEntryForm';
import { EntryDetails, TYPE_ICON } from './EntryDetails';
import styles from '../NewEntry.module.css';

type Props = {
  draft: EntryDraft;
  look: EntryLookups;
  now: Date;
  busy: boolean;
  error: string | null;
  onChange: (next: EntryDraft) => void;
  onSave: () => void;
  /** Editing a saved entry: the kinds it can switch between. */
  types?: EntryType[];
};

/** New entry: the phone's banner and panel, or every field on show with a
 *  preview on tablets and computers (build brief B1). */
export function EntryForm(props: Props) {
  const phone = useIsPhone();
  return phone ? <PhoneEntryForm {...props} /> : <WideEntryForm {...props} />;
}

/** Phones: the banner sums it up and opens its details; the amount and a note; then Save. */
function PhoneEntryForm({ draft, look, now, busy, error, onChange, onSave, types }: Props) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [tried, setTried] = useState(false);
  const problem = entryProblem(draft, look);
  const Icon = TYPE_ICON[draft.type];

  const save = () => {
    if (problem) {
      setTried(true);
      // Anything but the amount is chosen in the details.
      if (problem !== 'Type the amount.') setDetailsOpen(true);
      return;
    }
    onSave();
  };

  return (
    <div className={styles.form}>
      <div className={styles.bannerWrap}>
        <PressButton className={styles.banner} aria-expanded={detailsOpen} aria-controls="entry-details" onClick={() => setDetailsOpen((o) => !o)}>
          <span className={styles.bannerIcon} aria-hidden>
            <Icon size={18} />
          </span>
          <span className={styles.bannerText}>
            <span className={styles.bannerType}>{ENTRY_TITLE[draft.type]}</span>
            <span className={styles.bannerSummary}>{summaryOf(draft, look)}</span>
          </span>
          <span className={styles.bannerAction}>{detailsOpen ? 'Close' : 'Change'}</span>
        </PressButton>
        <AnimatePresence>
          {detailsOpen && (
            <motion.div id="entry-details" role="dialog" aria-label="Entry details" className={styles.detailsPanel} initial={menuFrom} animate={menuEnter} exit={{ ...menuFrom, transition: exit }} transition={snap}>
              <EntryDetails draft={draft} look={look} now={now} onChange={onChange} onDone={() => setDetailsOpen(false)} problem={tried ? problem : null} types={types} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AmountCard amount={draft.amount} note={draft.note} noNote={(draft.type === 'expense' || draft.type === 'income') && draft.notPlanned && !isLending(draft)} onAmount={(amount) => onChange({ ...draft, amount })} onNote={(note) => onChange({ ...draft, note })} />

      {(tried && problem) || error ? (
        <p className={styles.problem} role="alert">
          {error ?? problem}
        </p>
      ) : null}
      <Button onClick={save} loading={busy} className={styles.save}>
        {types ? 'Save changes' : saveLabel(draft)}
      </Button>
    </div>
  );
}
