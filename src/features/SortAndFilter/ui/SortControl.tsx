'use client';

import { useState } from 'react';
import { ArrowDownUp, ChevronDown, Plus, Trash2, X } from 'lucide-react';
import { directionLabels } from '@/src/core/shared/listQuery/engine';
import { AnchoredMenu, IconButton, PressButton, Select } from '@/src/shared/ui';
import { addSort, removeSort, setSort, sortLabel } from '../model/rules';
import type { ListControl } from './types';
import styles from './SortAndFilter.module.css';

/** The sort: as a chip ("Date, newest first") or as a title row icon
 *  button with a count. Both open the same panel. */
export function SortControl<T>({ list, as = 'chip' }: { list: ListControl<T>; as?: 'chip' | 'icon' }) {
  const [open, setOpen] = useState(false);
  const { query, setQuery, fields } = list;
  const sortable = fields.filter((f) => f.sortable !== false);
  const count = query.sorts.length;

  return (
    <div className={styles.anchor}>
      {as === 'chip' ? (
        <PressButton className={`${styles.chip} ${styles.chipOn}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <ArrowDownUp size={18} aria-hidden />
          {sortLabel(query, fields)}
          <ChevronDown size={16} aria-hidden />
        </PressButton>
      ) : (
        <IconButton icon={ArrowDownUp} label="Sort" tone={count ? 'active' : 'tonal'} badge={count} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)} />
      )}
      <AnchoredMenu open={open} onClose={() => setOpen(false)} label="Sort" role="dialog" align={as === 'icon' ? 'end' : 'start'} className={styles.panel}>
        <div className={styles.sortRows}>
          {query.sorts.map((sort, i) => {
            const field = fields.find((f) => f.id === sort.field);
            const dirs = field ? directionLabels(field) : { asc: 'Ascending', desc: 'Descending' };
            return (
              <div key={sort.id} className={styles.sortRow}>
                <Select
                  size="sm"
                  label="Sort by"
                  value={sort.field}
                  options={sortable.map((f) => ({ value: f.id, label: f.label }))}
                  onChange={(field) => setQuery((q) => setSort(q, i, { field }))}
                  className={styles.grow}
                />
                <Select
                  size="sm"
                  label="Order"
                  value={sort.dir}
                  options={[
                    { value: 'desc', label: dirs.desc },
                    { value: 'asc', label: dirs.asc },
                  ]}
                  onChange={(dir) => setQuery((q) => setSort(q, i, { dir }))}
                  className={styles.grow}
                />
                <PressButton className={styles.plainIcon} aria-label="Remove this sort" onClick={() => setQuery((q) => removeSort(q, i))}>
                  <X size={18} aria-hidden />
                </PressButton>
              </div>
            );
          })}
        </div>
        <div className={styles.panelActions}>
          {count < sortable.length && (
            <PressButton className={styles.panelAction} onClick={() => setQuery((q) => addSort(q, fields))}>
              <Plus size={18} aria-hidden className={styles.red} />
              Add a sort
            </PressButton>
          )}
          {count > 0 && (
            <PressButton
              className={styles.panelAction}
              onClick={() => {
                setQuery((q) => ({ ...q, sorts: [] }));
                setOpen(false);
              }}
            >
              <Trash2 size={18} aria-hidden className={styles.red} />
              Remove sort
            </PressButton>
          )}
        </div>
      </AnchoredMenu>
    </div>
  );
}
