'use client';

import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import type { EntryDraft, EntryLookups, EntryType } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import { Button, PressButton } from '@/src/shared/ui';
import { TYPE_ICON, useEntryFields, type EntryField } from './entryFields';
import styles from '../NewEntry.module.css';

export { TYPE_ICON } from './entryFields';

type Props = {
  draft: EntryDraft;
  look: EntryLookups;
  now: Date;
  onChange: (next: EntryDraft) => void;
  onDone: () => void;
  /** What still stops it being saved, once Save has been pressed. */
  problem: string | null;
  /** Editing a saved entry: only these kinds, and nothing that makes a debt or investment. */
  types?: EntryType[];
};

/** A field of the entry: its label and value; tapping opens its choices right under it. */
function Row({ field, open, onToggle }: { field: EntryField; open: boolean; onToggle: (id: EntryField['id']) => void }) {
  const { id, label, value, fixed, body: children, inline } = field;
  if (inline) return <div className={`${styles.row} ${styles.rowInline}`}>{inline}</div>;
  if (fixed)
    return (
      <div className={`${styles.row} ${styles.rowFixed}`}>
        <span className={styles.rowLabel}>{label}</span>
        <span className={styles.rowValue}>{value}</span>
      </div>
    );
  return (
    <div className={styles.rowWrap}>
      <PressButton className={`${styles.row} ${open ? styles.rowOpen : ''}`} aria-expanded={open} onClick={() => onToggle(id)}>
        <span className={styles.rowLabel}>{label}</span>
        <span className={styles.rowValue}>{value}</span>
        <motion.span className={styles.rowArrow} animate={{ rotate: open ? 90 : 0 }} transition={spring} aria-hidden>
          <ArrowUpRight size={18} />
        </motion.span>
      </PressButton>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div className={styles.rowBody} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring}>
            <div className={styles.rowInner}>{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** "What kind of entry" and every field it needs (design: Forms, "Expense details"). Phones. */
export function EntryDetails({ draft, look, now, onChange, onDone, problem, types }: Props) {
  const f = useEntryFields({ draft, look, now, onChange, types });
  return (
    <div className={styles.details}>
      <p className={styles.detailsLabel} id="kind-label">
        What kind of entry
      </p>
      <KindTiles kinds={f.kinds} type={draft.type} onPick={f.setType} />
      {f.planned}
      {f.emergency}
      <div className={styles.rows}>
        {f.fields.map((field) => (
          <Row key={field.key} field={field} open={f.open === field.id && !field.fixed} onToggle={f.toggle} />
        ))}
        {f.loan}
      </div>
      {f.dialogs}
      {problem && (
        <p className={styles.problem} role="status">
          {problem}
        </p>
      )}
      <Button variant="accent" onClick={onDone}>
        Done
      </Button>
    </div>
  );
}

/** The five kinds of entry; the red slides to the one chosen. */
export function KindTiles({ kinds, type, onPick, className }: { kinds: { value: EntryType; label: string }[]; type: EntryType; onPick: (t: EntryType) => void; className?: string }) {
  return (
    <div className={`${styles.types} ${className ?? ''}`} role="radiogroup" aria-labelledby="kind-label">
      {kinds.map((t) => {
        const Icon = TYPE_ICON[t.value];
        const on = type === t.value;
        return (
          <PressButton key={t.value} role="radio" aria-checked={on} className={`${styles.type} ${on ? styles.typeOn : ''}`} onClick={() => onPick(t.value)}>
            {on && <motion.span layoutId="entry-type" className={styles.typeHighlight} transition={spring} aria-hidden />}
            <span className={styles.typeContent}>
              <Icon size={18} aria-hidden />
              {t.label}
            </span>
          </PressButton>
        );
      })}
    </div>
  );
}
