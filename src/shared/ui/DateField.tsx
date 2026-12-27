'use client';

import { useId, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { AnchoredMenu } from './AnchoredMenu';
import { PressButton } from './PressButton';
import { RangeCalendar } from './RangeCalendar';
import styles from './Select.module.css';

type Props = {
  label: string;
  /** yyyy-MM-dd, or '' for none. */
  value: string;
  onChange: (day: string) => void;
  /** What the box says with no date. */
  placeholder?: string;
  /** Offers "No date" under the calendar. */
  clearable?: boolean;
  align?: 'start' | 'end';
  className?: string;
};

const pad = (n: number) => String(n).padStart(2, '0');
const toDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toDate = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** A date box that opens a month grid anchored under it ("20 Jan 2027"). */
export function DateField({ label, value, onChange, placeholder = 'Choose a date', clearable = false, align = 'start', className }: Props) {
  const [open, setOpen] = useState(false);
  const labelId = useId();
  const date = toDate(value);
  const shown = date ? date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : placeholder;
  return (
    <div data-field className={`${styles.field} ${className ?? ''}`}>
      <span id={labelId} className={styles.label}>
        {label}
      </span>
      <div className={styles.anchor}>
        <PressButton className={styles.box} aria-haspopup="dialog" aria-expanded={open} aria-labelledby={labelId} onClick={() => setOpen((o) => !o)}>
          <span className={`${styles.value} ${date ? '' : styles.placeholder}`}>{shown}</span>
          <CalendarDays size={18} aria-hidden />
        </PressButton>
        <AnchoredMenu open={open} onClose={() => setOpen(false)} label={label} role="dialog" align={align} className={styles.calendarMenu}>
          <RangeCalendar
            single
            from={date}
            to={date}
            onPick={(from) => {
              onChange(toDay(from));
              setOpen(false);
            }}
          />
          {clearable && date && (
            <PressButton
              className={styles.clearDate}
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
            >
              No date
            </PressButton>
          )}
        </AnchoredMenu>
      </div>
    </div>
  );
}
