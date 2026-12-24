'use client';

// The category box every form uses. It opens a window of its own (full
// screen on a phone) with a search box and a way to add a new category from
// what was typed (James, 24 December 2026). Under the box, the chosen one's
// explanation, with a link to write or change it.

import { useMemo, useState } from 'react';
import { SearchPicker } from '@/src/shared/ui';
import { useCategoryRows, type CategoryRow } from '../api/useCategoryChoices';
import { withMade, type CategoryType } from '../model/categories';
import { CategoryDialog } from './CategoryDialog';
import styles from './CategoryField.module.css';

type Props = {
  value: string | null;
  onChange: (id: string | null) => void;
  /** The form's own list of this type. */
  categories: { id: string; name: string }[];
  type: CategoryType;
  label?: string;
  /** The empty choice: "No category". Null when one must be chosen. */
  none?: string | null;
};

export function CategoryField({ value, onChange, categories, type, label = 'Category', none = 'No category' }: Props) {
  const { rows } = useCategoryRows();
  const [made, setMade] = useState<CategoryRow[]>([]);
  const [dialog, setDialog] = useState<null | 'new' | 'explain'>(null);
  const [typed, setTyped] = useState('');
  const list = useMemo(() => withMade(categories, made.filter((m) => m.type === type)), [categories, made, type]);
  const chosen = useMemo(() => (value ? (made.find((m) => m.id === value) ?? rows.find((r) => r.id === value) ?? null) : null), [value, made, rows]);
  const chosenName = list.find((c) => c.id === value)?.name ?? chosen?.name;

  const saved = (row: CategoryRow) => {
    setMade((m) => [...m.filter((x) => x.id !== row.id), row]);
    onChange(row.id);
  };

  return (
    <div data-field className={styles.field}>
      <SearchPicker
        label={label}
        value={value ?? ''}
        placeholder={none ?? 'Choose a category'}
        options={[...(none !== null ? [{ value: '', label: none }] : []), ...list.map((c) => ({ value: c.id, label: c.name, note: (made.find((m) => m.id === c.id) ?? rows.find((r) => r.id === c.id))?.notes || undefined }))]}
        onChange={(v) => onChange(v || null)}
        createLabel="New category"
        onCreate={(name) => {
          setTyped(name);
          setDialog('new');
        }}
      />
      {value && chosenName && (
        <p className={styles.note}>
          {chosen?.notes ? <span>{chosen.notes} </span> : null}
          <button type="button" className={styles.link} onClick={() => setDialog('explain')}>
            {chosen?.notes ? 'Change' : `Say what ${chosenName} covers`}
          </button>
        </p>
      )}
      {dialog && (
        <CategoryDialog
          onClose={() => setDialog(null)}
          onSaved={saved}
          type={type}
          startName={dialog === 'new' ? typed : ''}
          explain={dialog === 'explain'}
          editing={dialog === 'explain' ? (chosen ?? { id: value!, name: chosenName ?? '', type, notes: '', archived: false }) : null}
        />
      )}
    </div>
  );
}
