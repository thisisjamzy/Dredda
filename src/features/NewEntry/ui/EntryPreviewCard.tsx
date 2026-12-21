'use client';

import { ArrowRight } from 'lucide-react';
import { motion } from 'motion/react';
import { Amount, EntryIcon, type EntryPreview, type PreviewChange, type PreviewKey } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import styles from '../NewEntry.module.css';

/** The field a person last changed, in words: "You changed the wallet." */
export const CHANGED_WORD: Record<PreviewKey['field'], string> = {
  wallet: 'the wallet',
  from: 'the wallet',
  to: 'the wallet',
  basket: 'the basket',
  category: 'the category',
  goal: 'the savings basket',
  debt: 'the debt',
  when: 'the date',
  note: 'the note',
};

export function Change({ c, marked }: { c: PreviewChange; marked: boolean }) {
  return (
    <li className={`${styles.change} ${marked ? styles.marked : ''}`}>
      <span className={styles.changeLabel}>{c.label}</span>
      <span className={styles.changeFigures}>
        <Amount value={c.before} className={styles.changeBefore} />
        <ArrowRight size={14} aria-label="becomes" />
        <Amount value={c.after} className={styles.changeAfter} />
      </span>
      {c.share !== undefined && (
        <span className={styles.changeBar} aria-hidden>
          <motion.span className={styles.changeFill} initial={false} animate={{ scaleX: c.share }} transition={spring} />
        </span>
      )}
      {c.note && <span className={styles.changeNote}>{c.note}</span>}
    </li>
  );
}

type Props = {
  preview: EntryPreview;
  /** The field changed last, after it had a value: its rows are marked. */
  changed: PreviewKey['field'] | null;
};

/** "How it will look": the row, its key facts, and what changes, before and after (build brief B1). */
export function EntryPreviewCard({ preview, changed }: Props) {
  const { row, chip, keys, changes, fine } = preview;
  const touches = (field: PreviewChange['field']) => changed !== null && (field === changed || (changed === 'from' && field === 'wallet') || (changed === 'wallet' && (field === 'from' || field === 'to')) || ((changed === 'from' || changed === 'to') && (field === 'from' || field === 'to')));
  return (
    <section className={styles.previewCard} aria-label="Preview">
      <div className={styles.previewFirst}>
        <div className={styles.previewRow}>
          <EntryIcon row={row} />
          <span className={styles.previewText}>
            <span className={styles.previewTitle}>{row.title}</span>
            {row.note && <span className={styles.previewNote}>{row.note}</span>}
            {chip && <span className={`${styles.previewChip} ${chip.tone === 'off' ? styles.previewChipOff : ''}`}>{chip.label}</span>}
          </span>
          <span className={styles.previewFigure}>
            <Amount value={row.amount} signed={row.kind !== 'transfer'} className={styles.previewAmount} />
            <span className={styles.previewCurrency}>FCFA</span>
          </span>
        </div>
        <dl className={styles.keys}>
          {keys.map((k) => (
            <div key={k.label} className={`${styles.key2} ${touches(k.field) ? styles.marked : ''}`}>
              <dt>{k.label}</dt>
              <dd className={k.value === 'No note yet' || k.value === 'Not chosen yet' ? styles.keyEmpty : ''}>{k.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className={styles.previewSecond}>
        <p className={styles.changesHead}>What changes</p>
        {changes.length ? (
          <ul className={styles.changes}>
            {changes.map((c) => (
              <Change key={c.key} c={c} marked={touches(c.field)} />
            ))}
          </ul>
        ) : (
          <p className={styles.keyEmpty}>{row.amount === 0 ? 'Type the amount to see what it changes.' : 'Choose the rest to see what it changes.'}</p>
        )}
        <p className={styles.fine} aria-live="polite">
          {changed && changes.length > 0 && `You changed ${CHANGED_WORD[changed]}. Everything above has been worked out again. `}
          {fine}
        </p>
      </div>
    </section>
  );
}
