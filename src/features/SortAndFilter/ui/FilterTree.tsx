'use client';

import { useState } from 'react';
import { ChevronDown, Filter, Plus, X } from 'lucide-react';
import { isFilterGroup, valueless, type FieldDef, type FilterGroup, type Join, type Rule } from '@/src/core/shared/listQuery/engine';
import { AnchoredMenu, PressButton, Select } from '@/src/shared/ui';
import { addGroup, addTreeRule, changeTreeField, changeTreeOperator, clearTree, dropEmptyTree, removeGroup, removeTreeRule, setJoin, treeLabel, treeOf, treeShortLabel, updateTreeRule } from '../model/filterTree';
import { operatorLabel, operatorsFor, ruleLabel } from '../model/rules';
import { RuleValue } from './RuleEditor';
import type { FieldLook, ListControl } from './types';
import styles from './SortAndFilter.module.css';

const JOINS: { value: Join; label: string }[] = [
  { value: 'and', label: 'And' },
  { value: 'or', label: 'Or' },
];

/** "Where" for the first filter of a level; the joining word, a small menu, after it. */
function Lead({ first, join, onJoin, label }: { first: boolean; join: Join; onJoin: (j: Join) => void; label: string }) {
  if (first) return <span className={styles.treeWhere}>Where</span>;
  return <Select size="sm" label={label} value={join} options={JOINS} onChange={onJoin} />;
}

function TreeRule<T>({ list, look, rule, lead, fields }: { list: ListControl<T>; look: FieldLook; rule: Rule; lead: React.ReactNode; fields: FieldDef<T>[] }) {
  const [open, setOpen] = useState(false);
  const field = list.fields.find((f) => f.id === rule.field);
  if (!field) return null;
  const set = (value: unknown) => list.setQuery((q) => updateTreeRule(q, rule.id, { value }));
  const words = ruleLabel(rule, field, look.now, look.money);
  return (
    <div className={styles.treeRow}>
      <span className={styles.treeLead}>{lead}</span>
      <span className={styles.treeParts}>
        <Select
          size="sm"
          label="Filter by"
          value={field.id}
          options={fields.map((f) => ({ value: f.id, label: f.label }))}
          onChange={(id) => {
            const next = fields.find((f) => f.id === id);
            if (next) list.setQuery((q) => changeTreeField(q, rule.id, next));
          }}
        />
        <Select size="sm" label={`How to match ${field.label.toLowerCase()}`} value={rule.op} options={operatorsFor(field.type).map((op) => ({ value: op, label: operatorLabel(op) }))} onChange={(op) => list.setQuery((q) => changeTreeOperator(q, rule, op, field.type))} />
        {!valueless(rule.op) && (
          <span className={styles.anchor}>
            <PressButton className={styles.treeValue} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
              <span className={styles.chipText}>{words === field.label ? 'Choose' : words}</span>
              <ChevronDown size={14} aria-hidden />
            </PressButton>
            <AnchoredMenu open={open} onClose={() => setOpen(false)} label={`${field.label} values`} role="dialog" className={styles.panel}>
              <RuleValue field={field} rule={rule} look={look} set={set} />
            </AnchoredMenu>
          </span>
        )}
      </span>
      <PressButton className={styles.plainIcon} aria-label={`Remove the ${field.label.toLowerCase()} filter`} onClick={() => list.setQuery((q) => removeTreeRule(q, rule.id))}>
        <X size={16} aria-hidden />
      </PressButton>
    </div>
  );
}

function TreeGroup<T>({ list, look, group, lead, fields }: { list: ListControl<T>; look: FieldLook; group: FilterGroup; lead: React.ReactNode; fields: FieldDef<T>[] }) {
  return (
    <div className={`${styles.treeRow} ${styles.treeRowGroup}`}>
      <span className={styles.treeLead}>{lead}</span>
      <div className={styles.treeGroup}>
        {group.items.map((r, i) => (
          <TreeRule key={r.id} list={list} look={look} rule={r} fields={fields} lead={<Lead first={i === 0} join={group.join} onJoin={(j) => list.setQuery((q) => setJoin(q, group.id, j))} label="Join the filters in this group" />} />
        ))}
        <span className={styles.treeGroupFoot}>
          <PressButton className={styles.addFilter} onClick={() => list.setQuery((q) => addTreeRule(q, fields[0], group.id))}>
            <Plus size={16} aria-hidden />
            Add a filter to this group
          </PressButton>
          <PressButton className={styles.plainIcon} aria-label="Remove this group" onClick={() => list.setQuery((q) => removeGroup(q, group.id))}>
            <X size={16} aria-hidden />
          </PressButton>
        </span>
      </div>
    </div>
  );
}

/** The Filters panel (build brief C1): every filter as a sentence, groups in a box. */
export function FilterTreePanel<T>({ list, look, count }: { list: ListControl<T>; look: FieldLook; count?: string }) {
  const tree = treeOf(list.query);
  const fields = list.fields.filter((f) => f.filterable !== false);
  return (
    <div className={styles.tree}>
      <div className={styles.treeHead}>
        <span className={styles.treeTitle}>Filters</span>
        <button type="button" className={styles.clearAll} onClick={() => list.setQuery((q) => clearTree(q))}>
          Clear all
        </button>
      </div>
      {tree.items.map((x, i) => {
        const lead = <Lead first={i === 0} join={tree.join} onJoin={(j) => list.setQuery((q) => setJoin(q, null, j))} label="Join the filters" />;
        return isFilterGroup(x) ? <TreeGroup key={x.id} list={list} look={look} group={x} lead={lead} fields={fields} /> : <TreeRule key={x.id} list={list} look={look} rule={x} lead={lead} fields={fields} />;
      })}
      <div className={styles.treeAdd}>
        <PressButton className={styles.addFilter} onClick={() => list.setQuery((q) => addTreeRule(q, fields[0], null))}>
          <Plus size={16} aria-hidden />
          Add a filter
        </PressButton>
        <PressButton className={styles.addFilter} onClick={() => list.setQuery((q) => addGroup(q, fields[0]))}>
          <Plus size={16} aria-hidden />
          Add a filter group
        </PressButton>
      </div>
      {count && <p className={styles.treeCount}>{count}</p>}
    </div>
  );
}

/** The bar's one chip for the whole rule once there is a group; it opens the Filters panel. */
export function FilterTreeChip<T>({ list, look, count }: { list: ListControl<T>; look: FieldLook; count?: string }) {
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
    list.setQuery((q) => dropEmptyTree(q));
  };
  return (
    <div className={styles.anchor}>
      <PressButton className={`${styles.chip} ${styles.chipOn}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        <Filter size={18} aria-hidden />
        <span className={`${styles.chipText} ${styles.treeLong}`}>{treeLabel(list.query, list.fields, look.now, look.money)}</span>
        <span className={`${styles.chipText} ${styles.treeShort}`}>{treeShortLabel(list.query)}</span>
        <ChevronDown size={16} aria-hidden />
      </PressButton>
      <AnchoredMenu open={open} onClose={close} label="Filters" role="dialog" className={`${styles.panel} ${styles.treePanel}`}>
        <FilterTreePanel list={list} look={look} count={count} />
      </AnchoredMenu>
    </div>
  );
}
