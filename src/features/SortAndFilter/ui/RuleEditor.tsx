'use client';

import { useState } from 'react';
import { MoreHorizontal, Trash2 } from 'lucide-react';
import { parseDay, valueless, type DateValue, type FieldDef, type Rule } from '@/src/core/shared/listQuery/engine';
import { AnchoredMenu, Checkbox, PressButton, RangeCalendar, Select } from '@/src/shared/ui';
import { dayKey } from '@/src/shared/lib/dates';
import { changeOperator, operatorLabel, operatorsFor, removeRule, updateRule } from '../model/rules';
import { periodOf, periodValue, type PeriodId } from '../model/periods';
import type { FieldLook, ListControl } from './types';
import styles from './SortAndFilter.module.css';

const PERIODS: { id: PeriodId; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'this_week', label: 'This week' },
  { id: 'this_month', label: 'This month' },
  { id: 'last_month', label: 'Last month' },
  { id: 'this_year', label: 'This year' },
  { id: 'dates', label: 'Choose dates' },
];

const TEXT_HINT: Record<string, string> = { name: 'Type a word, like taxi', note: 'Type a word, like rice' };

/** One filter: its field, the operator, and the value the way that field
 *  is chosen (ticks for names, words for text, a calendar for dates). */
export function RuleEditor<T>({ list, rule, look, onDone }: { list: ListControl<T>; rule: Rule; look: FieldLook; onDone: () => void }) {
  const { setQuery, fields } = list;
  const field = fields.find((f) => f.id === rule.field) as FieldDef<T> | undefined;
  const [more, setMore] = useState(false);
  if (!field) return null;
  const set = (value: unknown) => setQuery((q) => updateRule(q, rule.id, { value }));

  return (
    <div className={styles.editor}>
      <div className={styles.editorHead}>
        <span className={styles.editorField}>{field.label}</span>
        <Select
          size="sm"
          label={`How to match ${field.label.toLowerCase()}`}
          value={rule.op}
          options={operatorsFor(field.type).map((op) => ({ value: op, label: operatorLabel(op) }))}
          onChange={(op) => setQuery((q) => changeOperator(q, rule, op, field.type))}
        />
        <div className={`${styles.anchor} ${styles.pushEnd}`}>
          <PressButton className={styles.plainIcon} aria-label="More for this filter" aria-haspopup="menu" aria-expanded={more} onClick={() => setMore((m) => !m)}>
            <MoreHorizontal size={18} aria-hidden />
          </PressButton>
          <AnchoredMenu open={more} onClose={() => setMore(false)} label="Filter options" align="end">
            <button
              type="button"
              role="menuitem"
              className={styles.menuRow}
              onClick={() => {
                setQuery((q) => removeRule(q, rule.id));
                onDone();
              }}
            >
              <Trash2 size={18} aria-hidden className={styles.red} />
              Remove filter
            </button>
          </AnchoredMenu>
        </div>
      </div>
      {!valueless(rule.op) && <RuleValue field={field} rule={rule} look={look} set={set} />}
    </div>
  );
}

export function RuleValue<T>({ field, rule, look, set }: { field: FieldDef<T>; rule: Rule; look: FieldLook; set: (v: unknown) => void }) {
  if (field.type === 'select') {
    const chosen = new Set((rule.value as string[] | null) ?? []);
    return (
      <ul className={styles.choices}>
        {(field.options ?? []).map((o) => {
          const on = chosen.has(o.value);
          const hint = look.hint?.(field.id, o.value);
          return (
            <li key={o.value} className={`${styles.choice} ${on ? styles.choiceOn : ''}`}>
              <Checkbox
                checked={on}
                label={o.label}
                hideLabel={false}
                onChange={(next) => set(next ? [...chosen, o.value] : [...chosen].filter((v) => v !== o.value))}
                className={styles.choiceCheck}
              />
              {hint && <span className={styles.choiceHint}>{hint}</span>}
            </li>
          );
        })}
      </ul>
    );
  }
  if (field.type === 'date') return <DateValueEditor value={(rule.value as DateValue | null) ?? null} op={rule.op} now={look.now} set={set} />;
  if (field.type === 'currency' || field.type === 'number') {
    const between = rule.op === 'between';
    const v = rule.value as number | [number, number] | null;
    const pair = Array.isArray(v) ? v : [null, null];
    const num = (s: string) => (s === '' ? null : Number(s.replace(/\D/g, '')));
    return between ? (
      <div className={styles.twoInputs}>
        <input className={styles.input} inputMode="numeric" aria-label="From" placeholder="From" value={pair[0] ?? ''} onChange={(e) => set([num(e.target.value), pair[1]])} />
        <input className={styles.input} inputMode="numeric" aria-label="To" placeholder="To" value={pair[1] ?? ''} onChange={(e) => set([pair[0], num(e.target.value)])} />
      </div>
    ) : (
      <input className={styles.input} inputMode="numeric" aria-label="Amount" placeholder="Type an amount" value={typeof v === 'number' ? v : ''} onChange={(e) => set(num(e.target.value))} />
    );
  }
  return <input className={styles.input} aria-label={field.label} placeholder={TEXT_HINT[field.id] ?? 'Type a word'} value={typeof rule.value === 'string' ? rule.value : ''} onChange={(e) => set(e.target.value)} />;
}

function DateValueEditor({ value, op, now, set }: { value: DateValue | null; op: Rule['op']; now: Date; set: (v: DateValue) => void }) {
  const [choosing, setChoosing] = useState(() => periodOf(value, now) === 'dates');
  const period = choosing ? 'dates' : periodOf(value, now);
  const range = value && 'from' in value ? value : value && 'date' in value ? { from: value.date, to: value.date } : null;
  const from = range ? parseDay(range.from) : null;
  const to = range ? parseDay(range.to) : null;

  if (op !== 'within') {
    // One day: is, before, after, on or before, on or after.
    const day = value && 'date' in value ? value.date : '';
    return <input type="date" className={styles.input} aria-label="Day" value={day} max={dayKey(now)} onChange={(e) => e.target.value && set({ date: e.target.value })} />;
  }

  return (
    <div className={styles.dateEditor}>
      <div className={styles.periods} role="group" aria-label="Period">
        {PERIODS.map((p) => (
          <PressButton
            key={p.id}
            aria-pressed={period === p.id}
            className={`${styles.period} ${period === p.id ? styles.periodOn : ''}`}
            onClick={() => {
              if (p.id === 'dates') {
                setChoosing(true);
                if (!range) set({ from: dayKey(new Date(now.getFullYear(), now.getMonth(), 1)), to: dayKey(now) });
                return;
              }
              setChoosing(false);
              set(periodValue(p.id, now));
            }}
          >
            {p.label}
          </PressButton>
        ))}
      </div>
      {period === 'dates' && (
        <>
          <div className={styles.twoInputs}>
            <label className={styles.dateField}>
              From
              <input type="date" className={styles.input} value={range?.from ?? ''} max={dayKey(now)} onChange={(e) => e.target.value && set({ from: e.target.value, to: range?.to ?? e.target.value })} />
            </label>
            <label className={styles.dateField}>
              To
              <input type="date" className={styles.input} value={range?.to ?? ''} max={dayKey(now)} onChange={(e) => e.target.value && set({ from: range?.from ?? e.target.value, to: e.target.value })} />
            </label>
          </div>
          <RangeCalendar from={from} to={to} max={now} onPick={(a, b) => set({ from: dayKey(a), to: dayKey(b ?? a) })} />
        </>
      )}
    </div>
  );
}
