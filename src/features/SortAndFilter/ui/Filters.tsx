'use client';

import { useState } from 'react';
import { ChevronDown, Filter, Plus, Search, X } from 'lucide-react';
import { filterCount, type FieldDef } from '@/src/core/shared/listQuery/engine';
import { AnchoredMenu, IconButton, PressButton } from '@/src/shared/ui';
import { addRule, dropEmpty, ruleLabel } from '../model/rules';
import { addGroup, dropEmptyTree } from '../model/filterTree';
import { FilterTreeChip, FilterTreePanel } from './FilterTree';
import { RuleEditor } from './RuleEditor';
import type { FieldLook, ListControl } from './types';
import styles from './SortAndFilter.module.css';

/** The list of fields to filter by, with a search; picking one adds a
 *  filter and opens it in the same place. */
function FieldPicker<T>({ list, look, onDone, count }: { list: ListControl<T>; look: FieldLook; onDone: () => void; count?: string }) {
  const [words, setWords] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const rule = editing ? list.query.filters.find((r) => r.id === editing) : undefined;
  // Once there is a group, filters are changed in the Filters panel.
  if (list.query.filterTree) return <FilterTreePanel list={list} look={look} count={count} />;
  if (rule) return <RuleEditor list={list} rule={rule} look={look} onDone={onDone} />;

  const fields = list.fields.filter((f) => f.filterable !== false && f.label.toLowerCase().includes(words.trim().toLowerCase()));
  const pick = (field: FieldDef<T>) => {
    const { query, ruleId } = addRule(list.query, field);
    list.setQuery(query);
    setEditing(ruleId);
  };
  return (
    <div className={styles.picker}>
      <label className={styles.searchField}>
        <Search size={18} aria-hidden />
        <input className={styles.searchInput} placeholder="Filter by..." aria-label="Filter by" value={words} onChange={(e) => setWords(e.target.value)} />
      </label>
      <ul className={styles.fieldList}>
        {fields.map((f) => {
          const Icon = look.icons[f.id] ?? Filter;
          return (
            <li key={f.id}>
              <button type="button" className={styles.menuRow} onClick={() => pick(f)}>
                <Icon size={20} aria-hidden className={styles.red} />
                {f.label}
              </button>
            </li>
          );
        })}
        {fields.length === 0 && <li className={styles.empty}>Nothing matches that.</li>}
      </ul>
      <button type="button" className={`${styles.menuRow} ${styles.addGroupRow}`} onClick={() => list.setQuery((q) => addGroup(q, list.fields.find((f) => f.filterable !== false)!))}>
        <Plus size={20} aria-hidden className={styles.red} />
        Add a filter group
      </button>
    </div>
  );
}

/** Add filter: as the "+ Add filter" link or the title row's filter button. */
export function AddFilter<T>({ list, look, as = 'link', showing }: { list: ListControl<T>; look: FieldLook; as?: 'link' | 'icon'; /** "Showing 6 of 318 transactions" */ showing?: string }) {
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
    list.setQuery((q) => dropEmptyTree(dropEmpty(q)));
  };
  const count = filterCount(list.query);
  return (
    <div className={styles.anchor}>
      {as === 'link' ? (
        <PressButton className={styles.addFilter} aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
          <Plus size={18} aria-hidden />
          Add filter
        </PressButton>
      ) : (
        <IconButton icon={Filter} label="Filter" tone={count ? 'active' : 'tonal'} badge={count} aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))} />
      )}
      <AnchoredMenu open={open} onClose={close} label="Add a filter" role="dialog" align={as === 'icon' ? 'end' : 'start'} className={`${styles.panel} ${list.query.filterTree ? styles.treePanel : ''}`}>
        {open && <FieldPicker list={list} look={look} onDone={close} count={showing} />}
      </AnchoredMenu>
    </div>
  );
}

/** One chip per filter that is on; each opens its own editor. */
export function FilterChips<T>({ list, look, showing }: { list: ListControl<T>; look: FieldLook; showing?: string }) {
  if (list.query.filterTree) return <FilterTreeChip list={list} look={look} count={showing} />;
  return (
    <>
      {list.query.filters.map((rule) => (
        <FilterChip key={rule.id} list={list} look={look} ruleId={rule.id} />
      ))}
    </>
  );
}

function FilterChip<T>({ list, look, ruleId }: { list: ListControl<T>; look: FieldLook; ruleId: string }) {
  const [open, setOpen] = useState(false);
  const rule = list.query.filters.find((r) => r.id === ruleId);
  if (!rule) return null;
  const field = list.fields.find((f) => f.id === rule.field);
  const Icon = look.icons[rule.field] ?? Filter;
  const close = () => {
    setOpen(false);
    list.setQuery((q) => dropEmpty(q));
  };
  return (
    <div className={styles.anchor}>
      <PressButton className={`${styles.chip} ${styles.chipOn}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        <Icon size={18} aria-hidden />
        <span className={styles.chipText}>{ruleLabel(rule, field, look.now, look.money)}</span>
        <ChevronDown size={16} aria-hidden />
      </PressButton>
      <AnchoredMenu open={open} onClose={close} label={`${field?.label ?? 'Filter'} filter`} role="dialog" className={styles.panel}>
        <RuleEditor list={list} rule={rule} look={look} onDone={close} />
      </AnchoredMenu>
    </div>
  );
}

/** The title row's search: a button that opens a search box in its place. */
export function SearchControl<T>({ list, label = 'Search transactions' }: { list: ListControl<T>; label?: string }) {
  const [open, setOpen] = useState(() => list.query.search !== '');
  if (!open) return <IconButton icon={Search} label="Search" onClick={() => setOpen(true)} />;
  return (
    <label className={`${styles.searchField} ${styles.searchOpen}`}>
      <Search size={18} aria-hidden />
      <input
        className={styles.searchInput}
        type="search"
        placeholder="Search"
        aria-label={label}
        // Opened by the person on purpose, so it takes the cursor.
        autoFocus
        value={list.query.search}
        onChange={(e) => list.setQuery((q) => ({ ...q, search: e.target.value }))}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      />
      <PressButton
        className={styles.plainIcon}
        aria-label="Close search"
        onClick={() => {
          list.setQuery((q) => ({ ...q, search: '' }));
          setOpen(false);
        }}
      >
        <X size={18} aria-hidden />
      </PressButton>
    </label>
  );
}
