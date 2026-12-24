'use client';

// A long list to choose from, such as categories (James, 24 December 2026):
// the box looks like a Select, but it opens a window of its own, full
// screen on a phone, with a search box on top and a way to make a new one
// from what was typed. Only the list scrolls, never the page behind it.

import { useId, useState } from 'react';
import { Check, ChevronDown, Plus, Search } from 'lucide-react';
import { Dialog } from './Overlay';
import { PressButton } from './PressButton';
import box from './Select.module.css';
import styles from './SearchPicker.module.css';

export interface PickerOption {
  value: string;
  label: string;
  /** A line under the name, such as what a category covers. */
  note?: string;
}

type Props = {
  label: string;
  value: string;
  options: PickerOption[];
  onChange: (value: string) => void;
  /** What the box says with nothing chosen. */
  placeholder?: string;
  /** "New category": shown at the foot of the list, and as "Add "..."" once something is typed that is not there. */
  createLabel?: string;
  onCreate?: (typed: string) => void;
};

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export function SearchPicker({ label, value, options, onChange, placeholder = 'Choose', createLabel, onCreate }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const labelId = useId();
  const chosen = options.find((o) => o.value === value);
  const q = fold(query);
  const shown = q ? options.filter((o) => fold(o.label).includes(q) || fold(o.note ?? '').includes(q)) : options;
  const exact = q && options.some((o) => fold(o.label) === q);
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const create = () => {
    const typed = query.trim();
    close();
    onCreate?.(typed);
  };

  return (
    <div data-field className={box.field}>
      <span id={labelId} className={box.label}>
        {label}
      </span>
      <PressButton className={box.box} aria-haspopup="dialog" aria-expanded={open} aria-labelledby={labelId} onClick={() => setOpen(true)}>
        <span className={`${box.value} ${chosen ? '' : box.placeholder}`}>{chosen?.label ?? placeholder}</span>
        <ChevronDown size={18} aria-hidden />
      </PressButton>
      <Dialog open={open} onClose={close} title={label} phone="page" top>
        <div className={styles.body}>
          <label className={styles.search}>
            <Search size={18} aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${label.toLowerCase()}`}
              aria-label={`Search ${label.toLowerCase()}`}
              autoComplete="off"
              enterKeyHint="done"
              data-autofocus
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (shown.length === 1) {
                  onChange(shown[0].value);
                  close();
                } else if (q && !exact && onCreate) create();
              }}
            />
          </label>
          <ul className={styles.list} role="listbox" aria-label={label}>
            {shown.map((o) => (
              <li key={o.value || 'none'}>
                <button
                  type="button"
                  role="option"
                  aria-selected={o.value === value}
                  className={`${styles.option} ${o.value === value ? styles.chosen : ''}`}
                  onClick={() => {
                    onChange(o.value);
                    close();
                  }}
                >
                  <span className={styles.text}>
                    <span>{o.label}</span>
                    {o.note && <span className={styles.note}>{o.note}</span>}
                  </span>
                  {o.value === value && <Check size={18} aria-hidden className={styles.check} />}
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className={styles.empty}>Nothing called {query.trim()} yet.</li>}
          </ul>
          {onCreate && createLabel && (
            <button type="button" className={styles.create} onClick={create}>
              <Plus size={18} aria-hidden />
              {q && !exact ? `Add "${query.trim()}"` : createLabel}
            </button>
          )}
        </div>
      </Dialog>
    </div>
  );
}
