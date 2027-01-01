'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, PanelRightClose, PanelRightOpen, Trash2, X } from 'lucide-react';
import { amount as fmt, amountOfEntry, editChanges, editPreviewOf, entryProblem, isLending, EntryIcon, Amount, hasEdits, type EditPreview, type EntryDraft, type EntryLookups, type EntryType } from '@/src/entities/Money';
import { useIsPhone } from '@/src/shared/lib/useIsPhone';
import { Button, PressButton, Segmented } from '@/src/shared/ui';
import { AmountCard } from './AmountCard';
import { KindTiles } from './EntryDetails';
import { Change } from './EntryPreviewCard';
import { useEntryFields, type FieldId } from './entryFields';
import { Cell } from './WideEntryForm';
import styles from '../NewEntry.module.css';

type Props = {
  title: string;
  /** "Groceries, Tue 15 Dec 2026" */
  subtitle: string;
  original: EntryDraft;
  draft: EntryDraft;
  look: EntryLookups;
  now: Date;
  busy: boolean;
  error: string | null;
  types: EntryType[];
  onChange: (next: EntryDraft) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete: () => void;
};

/** Which cells each change outlines. */
const CELLS: Record<string, FieldId[]> = { wallet: ['from', 'to'], from: ['from'], to: ['to'], basket: ['basket'], item: ['item'], category: ['category'], date: ['date'], time: ['time'], note: ['what'], emergency: ['emergency'] };

function EditPreviewCard({ preview, onHide }: { preview: EditPreview; onHide?: () => void }) {
  const { row, chip, keys, yours, does, fine } = preview;
  const changed = new Set(yours.map((y) => y.key));
  const touched = (field: string) => changed.has(field) || (field === 'wallet' && (changed.has('from') || changed.has('to'))) || (field === 'when' && (changed.has('date') || changed.has('time'))) || (field === 'basket' && changed.has('item'));
  return (
    <section className={`${styles.previewCard} ${styles.editPreview}`} aria-label="Preview">
      <div className={styles.editPreviewHead}>
        <div>
          <h2 className={styles.previewH2}>Preview</h2>
          <p className={styles.previewSub}>How it will look in your list</p>
        </div>
        {onHide && (
          <PressButton className={styles.hidePreview} aria-label="Hide the preview" onClick={onHide}>
            <PanelRightClose size={18} aria-hidden />
          </PressButton>
        )}
      </div>
      <div className={`${styles.previewRow} ${yours.length ? styles.marked : ''} ${styles.editRow}`}>
        <EntryIcon row={row} />
        <span className={styles.previewText}>
          <span className={styles.previewTitle}>{row.title}</span>
          {row.note && <span className={styles.previewNote}>{row.note}</span>}
        </span>
        <span className={styles.previewFigure}>
          <Amount value={row.amount} signed={row.kind !== 'transfer'} className={styles.previewAmount} />
          {chip && <span className={`${styles.previewChip} ${chip.tone === 'off' ? styles.previewChipOff : ''}`}>{chip.label}</span>}
        </span>
      </div>
      <dl className={styles.keys}>
        {keys.map((k) => (
          <div key={k.label} className={`${styles.key2} ${touched(k.field) ? styles.marked : ''}`}>
            <dt>{k.label}</dt>
            <dd>{k.value}</dd>
          </div>
        ))}
      </dl>
      <div className={styles.previewSecond}>
        <p className={styles.changesHead}>Your changes</p>
        {yours.length ? (
          <ul className={styles.yours}>
            {yours.map((y) => (
              <li key={y.key} className={styles.your}>
                <span className={styles.changesHead}>{y.label}</span>
                <span className={styles.changeFigures}>
                  <span className={styles.changeBefore}>{y.before}</span>
                  <ArrowRight size={14} aria-label="becomes" />
                  <span className={styles.yourAfter}>{y.after}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.keyEmpty}>Nothing changed yet.</p>
        )}
      </div>
      {does.length > 0 && (
        <div className={styles.previewSecond}>
          <p className={styles.changesHead}>What it does</p>
          <ul className={styles.changes}>
            {does.map((c) => (
              <Change key={c.key} c={c} marked />
            ))}
          </ul>
        </div>
      )}
      <p className={styles.fine}>{fine}</p>
    </section>
  );
}

/** Edit transaction in a side window (build brief B3): the form as in New
 *  entry, a preview of what the change does, and Save changes once something changed. */
export function EditEntryForm({ title, subtitle, original, draft, look, now, busy, error, types, onChange, onSave, onCancel, onDelete }: Props) {
  const phone = useIsPhone();
  const [tab, setTab] = useState<'edit' | 'preview'>('edit');
  const [showPreview, setShowPreview] = useState(true);
  const [tried, setTried] = useState(false);
  const f = useEntryFields({ draft, look, now, onChange, types, split: true });
  const preview = useMemo(() => editPreviewOf(original, draft, look, now), [original, draft, look, now]);
  const changes = useMemo(() => editChanges(original, draft, look), [original, draft, look]);
  const changed = hasEdits(original, draft, look);
  const problem = entryProblem(draft, look);
  const askWhat = (draft.type === 'expense' || draft.type === 'income') && draft.notPlanned && !isLending(draft);

  // "Was ..." for each changed cell.
  const was = new Map<FieldId, string>();
  for (const c of changes) for (const cell of CELLS[c.key] ?? []) was.set(cell, c.before);
  const amountWas = amountOfEntry(original.amount) !== amountOfEntry(draft.amount) ? fmt(amountOfEntry(original.amount)) : undefined;

  const save = () => {
    if (!changed) return;
    if (problem) return setTried(true);
    onSave();
  };

  const form = (
    <div className={styles.wideForm}>
      <div className={styles.wideGroup}>
        <p className={styles.detailsLabel} id="kind-label">
          What kind of entry
        </p>
        <KindTiles kinds={f.kinds} type={draft.type} onPick={f.setType} className={styles.wideTypes} />
      </div>
      <div className={styles.editAmount}>
        <AmountCard amount={draft.amount} note={draft.note} noNote={askWhat} labelled was={amountWas} onAmount={(a) => onChange({ ...draft, amount: a })} onNote={(note) => onChange({ ...draft, note })} />
      </div>
      <div className={styles.wideGroup}>
        <p className={styles.detailsLabel}>Details</p>
        <div className={styles.cells}>
          {f.fields.map((field) => (
            <Cell key={field.key} field={field} open={f.open === field.id} marked={was.has(field.id)} was={was.get(field.id)} onToggle={f.toggle} onClose={() => f.setOpen(null)} />
          ))}
        </div>
        {f.loan}
        {f.dialogs}
      </div>
    </div>
  );

  const card = <EditPreviewCard preview={preview} onHide={phone ? undefined : () => setShowPreview(false)} />;

  return (
    <div className={styles.edit}>
      <header className={styles.editHead}>
        <div>
          <h2 className={styles.editTitle}>{title}</h2>
          <p className={styles.previewSub}>{subtitle}</p>
        </div>
        <span className={styles.editHeadTools}>
          {!phone && !showPreview && (
            <PressButton className={styles.hidePreview} aria-label="Show the preview" onClick={() => setShowPreview(true)}>
              <PanelRightOpen size={18} aria-hidden />
            </PressButton>
          )}
          <PressButton className={styles.editClose} aria-label="Close" onClick={onCancel}>
            <X size={20} aria-hidden />
          </PressButton>
        </span>
      </header>

      {phone && <Segmented quiet label="Show" value={tab} options={[{ value: 'edit', label: 'Edit' }, { value: 'preview', label: 'Preview' }]} onChange={setTab} />}

      <div className={`${styles.editBody} ${!phone && showPreview ? styles.editBodyTwo : ''}`}>
        <div className={styles.editMain}>
          {phone ? (tab === 'edit' ? form : card) : form}
          <div className={styles.editFoot}>
            {(tried && problem) || error ? (
              <p className={styles.problem} role="alert">
                {error ?? problem}
              </p>
            ) : null}
            <div className={styles.editActions}>
              <PressButton className={styles.bin} aria-label="Delete this transaction" onClick={onDelete}>
                <Trash2 size={18} aria-hidden />
              </PressButton>
              <Button variant="outline" onClick={onCancel}>
                Cancel
              </Button>
              <Button onClick={save} loading={busy} disabled={!changed} aria-disabled={!changed}>
                Save changes
              </Button>
            </div>
          </div>
        </div>
        {!phone && showPreview && <div className={styles.editSide}>{card}</div>}
      </div>
    </div>
  );
}
