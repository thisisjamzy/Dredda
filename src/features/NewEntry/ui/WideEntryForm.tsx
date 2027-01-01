'use client';

import { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { entryProblem, isLending, previewOf, saveLabel, type EntryDraft, type EntryLookups, type EntryType, type PreviewKey } from '@/src/entities/Money';
import { AnchoredMenu, Button, PressButton } from '@/src/shared/ui';
import { AmountCard } from './AmountCard';
import { KindTiles } from './EntryDetails';
import { EntryPreviewCard } from './EntryPreviewCard';
import { useEntryFields, type EntryField, type FieldId } from './entryFields';
import styles from '../NewEntry.module.css';

type Props = {
  draft: EntryDraft;
  look: EntryLookups;
  now: Date;
  busy: boolean;
  error: string | null;
  onChange: (next: EntryDraft) => void;
  onSave: () => void;
  types?: EntryType[];
};

type Changed = { field: PreviewKey['field']; cells: FieldId[] };

/** What a person changed, when it already had a value: marked in the form and the preview. */
function changeOf(before: EntryDraft, after: EntryDraft): Changed | null {
  const was = (k: keyof EntryDraft) => before[k] !== null && before[k] !== '' && before[k] !== after[k];
  const into = after.type === 'income';
  const pair = after.type === 'transfer' || after.type === 'savings';
  if (before.type !== after.type) return null;
  if (was('fromId')) return { field: pair ? 'from' : 'wallet', cells: ['from'] };
  if (was('toId')) return { field: pair ? 'to' : into ? 'wallet' : 'to', cells: ['to'] };
  if (was('bucketId') || was('itemId')) return { field: 'basket', cells: ['basket', 'item'] };
  if (was('categoryId')) return { field: 'category', cells: ['category'] };
  if (was('goalId')) return { field: 'goal', cells: ['goal'] };
  if (was('debtId')) return { field: 'debt', cells: ['debt'] };
  if (was('day')) return { field: 'when', cells: ['date'] };
  if (before.time !== after.time && before.time !== null) return { field: 'when', cells: ['time'] };
  return null;
}

/** One white cell of the details: tapping it opens its choices anchored under it.
 *  Editing: a changed cell says what it was ("Was Cash bag"). */
export function Cell({ field, open, marked, onToggle, onClose, was }: { field: EntryField; open: boolean; marked: boolean; onToggle: (id: FieldId) => void; onClose: () => void; was?: string }) {
  const label = (
    <span className={styles.cellLabel}>
      {field.label}
      {was !== undefined && <span className={styles.wasChip}>Was {was}</span>}
    </span>
  );
  if (field.inline) return <div className={`${styles.cell} ${styles.cellInline} ${marked ? styles.cellMarked : ''}`}>{field.inline}</div>;
  if (field.fixed)
    return (
      <div className={`${styles.cell} ${styles.cellFixed}`}>
        <span className={styles.cellLabel}>{field.label}</span>
        <span className={styles.cellValue}>{field.value}</span>
      </div>
    );
  return (
    <div className={styles.cellWrap}>
      <PressButton className={`${styles.cell} ${marked ? styles.cellMarked : ''} ${open ? styles.cellOpen : ''}`} aria-expanded={open} aria-haspopup="dialog" onClick={() => onToggle(field.id)}>
        {label}
        <span className={styles.cellValue}>{field.value}</span>
        <ArrowUpRight size={16} className={styles.cellArrow} aria-hidden />
      </PressButton>
      <AnchoredMenu open={open} onClose={onClose} label={field.label} role="dialog" className={styles.cellMenu}>
        {field.body}
      </AnchoredMenu>
    </div>
  );
}

/** New entry on tablets and computers (build brief B1): every field on show,
 *  and a preview that is worked out again on every change. */
export function WideEntryForm({ draft, look, now, busy, error, onChange, onSave, types }: Props) {
  const [changed, setChanged] = useState<Changed | null>(null);
  const [tried, setTried] = useState(false);
  const change = (next: EntryDraft) => {
    const c = changeOf(draft, next);
    if (c) setChanged(c);
    else if (next.type !== draft.type) setChanged(null);
    onChange(next);
  };
  const f = useEntryFields({ draft, look, now, onChange: change, types, split: true });
  const problem = entryProblem(draft, look);
  // Not planned and Unexpected ask "What was it?", which is the note.
  const askWhat = (draft.type === 'expense' || draft.type === 'income') && draft.notPlanned && !isLending(draft);
  const preview = useMemo(() => previewOf(draft, look, now), [draft, look, now]);

  const save = () => {
    if (problem) return setTried(true);
    onSave();
  };

  return (
    <div className={styles.wide}>
      <div className={styles.wideForm}>
        <div className={styles.wideGroup}>
          <p className={styles.detailsLabel} id="kind-label">
            What kind of entry
          </p>
          <KindTiles kinds={f.kinds} type={draft.type} onPick={f.setType} className={styles.wideTypes} />
        </div>
        <div className={styles.amountArea}>
          <AmountCard amount={draft.amount} note={draft.note} noNote={askWhat} labelled onAmount={(amount) => change({ ...draft, amount })} onNote={(note) => change({ ...draft, note })} />
        </div>
        <div className={styles.wideGroup}>
          <p className={styles.detailsLabel}>Details</p>
          <div className={styles.cells}>
            {f.fields.map((field) => (
              <Cell key={field.key} field={field} open={f.open === field.id} marked={changed?.cells.includes(field.id) ?? false} onToggle={f.toggle} onClose={() => f.setOpen(null)} />
            ))}
          </div>
          {f.loan}
          {f.dialogs}
        </div>
      </div>

      <div className={styles.wideSide}>
        <div className={styles.previewHead}>
          <h2 className={styles.previewH2}>Preview</h2>
          <p className={styles.previewSub}>Updates as you fill it in</p>
        </div>
        <EntryPreviewCard preview={preview} changed={changed?.field ?? null} />
      </div>

      <div className={styles.wideSave}>
        {(tried && problem) || error ? (
          <p className={styles.problem} role="alert">
            {error ?? problem}
          </p>
        ) : null}
        <Button onClick={save} loading={busy} className={styles.save}>
          {types ? 'Save changes' : saveLabel(draft)}
        </Button>
      </div>
    </div>
  );
}
