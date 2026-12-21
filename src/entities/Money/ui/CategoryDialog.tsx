'use client';

// Add a category, or say what one covers, from anywhere a category is
// picked and from Settings. Opens full screen on phones.

import { useId, useState } from 'react';
import { Button, Dialog, Segmented, TextField } from '@/src/shared/ui';
import { createCategory, updateCategory } from '../api/categoryWrites';
import { keepPreviewCategory, useCategoryRows, type CategoryRow } from '../api/useCategoryChoices';
import { useWalletWriter } from '../api/useWalletWriter';
import { CATEGORY_TYPES, categoryProblem, NAME_MAX, NOTES_MAX, typeWord, type CategoryType } from '../model/categories';
import styles from './CategoryDialog.module.css';

type Props = {
  onClose: () => void;
  /** Saved: the category as it now is. */
  onSaved: (row: CategoryRow) => void;
  /** The one to explain or rename; none to add a new one. */
  editing?: CategoryRow | null;
  /** Its money type, when the picker already says it. */
  type?: CategoryType | null;
  /** A name to start from, such as what was typed. */
  startName?: string;
  /** Open on the explanation, for "Say what it covers". */
  explain?: boolean;
};

export function CategoryDialog({ onClose, onSaved, editing = null, type = null, startName = '', explain = false }: Props) {
  const notesId = useId();
  const { rows } = useCategoryRows();
  const [name, setName] = useState(editing?.name ?? startName);
  const [kind, setKind] = useState<CategoryType>(editing?.type ?? type ?? 'Expense');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [tried, setTried] = useState(false);
  const { run, busy, error, preview } = useWalletWriter();
  const problem = categoryProblem(name, kind, rows, editing?.id ?? null);
  const fixedType = Boolean(type) || Boolean(editing);

  const save = async () => {
    if (problem) return setTried(true);
    const { ok, value } = await run((uid) => (editing ? updateCategory(uid, editing.id, name, kind, notes).then(() => editing.id) : createCategory(uid, name, kind, notes)));
    if (!ok) return;
    const row: CategoryRow = { id: value ?? editing?.id ?? `cat-new-${Date.now()}`, name: name.trim(), type: kind, notes: notes.trim().slice(0, NOTES_MAX), archived: editing?.archived ?? false };
    if (preview) keepPreviewCategory(row);
    onSaved(row);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={editing ? (explain ? `What ${editing.name} covers` : `Edit ${editing.name}`) : 'New category'} phone="page">
      <form
        className={styles.body}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX + 10} error={tried ? problem : null} autoComplete="off" autoFocus={!explain} data-autofocus={!explain || undefined} />
        {fixedType ? (
          <p className={styles.fixed}>
            A {typeWord(kind)} category{editing ? '' : ', as this entry is'}.
          </p>
        ) : (
          <Segmented label="Used for" value={kind} options={CATEGORY_TYPES.map((t) => ({ value: t.value, label: t.label }))} onChange={setKind} />
        )}
        <div className={styles.field}>
          <label htmlFor={notesId} className={styles.label}>
            What it covers <span className={styles.optional}>(optional)</span>
          </label>
          <textarea
            id={notesId}
            className={styles.notes}
            value={notes}
            maxLength={NOTES_MAX}
            rows={3}
            placeholder="Say what goes here, so the right one is picked every time"
            onChange={(e) => setNotes(e.target.value)}
            data-autofocus={explain || undefined}
          />
          <span className={styles.count} aria-live="polite">
            {notes.length} of {NOTES_MAX}
          </span>
        </div>
        {error && (
          <p className={styles.problem} role="alert">
            {error}
          </p>
        )}
        <Button type="submit" loading={busy}>
          {editing ? 'Save' : 'Add category'}
        </Button>
      </form>
    </Dialog>
  );
}
