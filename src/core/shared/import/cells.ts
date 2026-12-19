// Spreadsheet cell parsing, ported from Dreda's task-list importer
// (src/shared/import/taskList.ts there). Only the generic pieces money
// imports need: plain cell text, Excel serials, day or month first, dates,
// times and instants in the household's time zone. Nothing about tasks.

export const DEFAULT_TIME_ZONE = 'Africa/Douala';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** A cell as text. A Date is never printed through UTC: its own calendar day. */
export function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return isNaN(value.getTime()) ? '' : iso(value.getFullYear(), value.getMonth() + 1, value.getDate());
  return String(value).trim();
}

// ---------------------------------------------------------------------------
// Dates

const EXCEL_EPOCH_DAYS = Math.floor(Date.UTC(1899, 11, 30) / 86_400_000);

/** An Excel date serial as yyyy-mm-dd (and its time of day, from the fraction). No time zone involved. */
export function excelSerial(serial: number): { date: string; minutes: number | null } {
  const days = Math.floor(serial);
  const d = new Date((EXCEL_EPOCH_DAYS + days) * 86_400_000);
  const fraction = serial - days;
  const minutes = fraction > 1e-9 ? Math.round(fraction * 1440) % 1440 : null;
  return { date: iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()), minutes };
}

const MONTH_WORDS: Record<string, number> = {
  jan: 1, january: 1, janvier: 1, janv: 1,
  feb: 2, february: 2, fevrier: 2, fev: 2, fevr: 2,
  mar: 3, march: 3, mars: 3,
  apr: 4, april: 4, avril: 4, avr: 4,
  may: 5, mai: 5,
  jun: 6, june: 6, juin: 6,
  jul: 7, july: 7, juillet: 7, juil: 7,
  aug: 8, august: 8, aout: 8,
  sep: 9, sept: 9, september: 9, septembre: 9,
  oct: 10, october: 10, octobre: 10,
  nov: 11, november: 11, novembre: 11,
  dec: 12, december: 12, decembre: 12,
};
const WEEKDAY_WORD = /^(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday|lun|mer|jeu|ven|sam|dim|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\.?,?\s+/;

/** Accents off, lower case, single spaces: for reading month names. */
const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export type DateOrder = 'dmy' | 'mdy';

/** What a cell says about the order of its numbers (only all-number dates like 05/12/2026 have one). */
export function orderEvidence(value: unknown): 'dmy' | 'mdy' | 'ambiguous' | null {
  if (typeof value === 'number') return null;
  const m = plain(cellText(value)).match(/^(\d{1,2})[/.\-](\d{1,2})(?:[/.\-]\d{2,4})?(?:[ t].*)?$/);
  if (!m) return null;
  const a = +m[1];
  const b = +m[2];
  if (a > 12 && b <= 12) return 'dmy';
  if (b > 12 && a <= 12) return 'mdy';
  return 'ambiguous';
}

export interface ColumnOrder {
  order: DateOrder;
  /** Every all-number value could be read either way: the setting decided. */
  ambiguous: boolean;
  /** Some values are only day first and others only month first. */
  conflict: boolean;
  /** An ambiguous value, for the sentence in the check step. */
  example: string | null;
}

/**
 * Day or month first for one column, from its own values: a first number
 * above 12 means day first, a second above 12 month first. Mixed is a
 * conflict (the rows that disagree are problems); all ambiguous uses the
 * household's setting (day first unless set).
 */
export function detectOrder(values: unknown[], fallback: DateOrder = 'dmy'): ColumnOrder {
  let dmy = 0;
  let mdy = 0;
  let example: string | null = null;
  for (const v of values) {
    const e = orderEvidence(v);
    if (e === 'dmy') dmy++;
    else if (e === 'mdy') mdy++;
    else if (e === 'ambiguous' && !example) example = cellText(v);
  }
  if (dmy && mdy) return { order: dmy >= mdy ? 'dmy' : 'mdy', ambiguous: false, conflict: true, example };
  if (dmy) return { order: 'dmy', ambiguous: false, conflict: false, example };
  if (mdy) return { order: 'mdy', ambiguous: false, conflict: false, example };
  return { order: fallback, ambiguous: example !== null, conflict: false, example };
}

/** "05/12/2026 is read as 5 December 2026." */
export function readAs(example: string, order: DateOrder): string {
  const r = parseDateCell(example, order, { y: 2000, m: 1, d: 1 });
  if (!r.date) return '';
  const [y, m, d] = r.date.split('-').map(Number);
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${example} is read as ${d} ${MONTHS[m - 1]} ${y}.`;
}

export interface DateCell {
  /** yyyy-mm-dd, or null when blank or unreadable. */
  date: string | null;
  /** A time written after the date in the same cell, in minutes. */
  minutes: number | null;
  invalid: boolean;
  /** The cell disagrees with its column's order (it only reads the other way). */
  disagrees?: boolean;
}

function valid(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** The next occurrence of a day and month from today (today counts). */
function nextYear(m: number, d: number, today: { y: number; m: number; d: number }): number {
  return m > today.m || (m === today.m && d >= today.d) ? today.y : today.y + 1;
}

const fullYear = (y: string) => (y.length === 2 ? 2000 + +y : +y);

/**
 * One date cell to yyyy-mm-dd: an Excel serial; ISO (with or without a
 * time); 05/12/2026, 5-12-26, 5.12.2026 in the column's order; month names
 * in English or French (5 Dec 2026, December 5, 2026, 5 décembre 2026);
 * any of them followed by a time. No year: the next occurrence from today.
 */
export function parseDateCell(value: unknown, order: DateOrder, today: { y: number; m: number; d: number }): DateCell {
  if (value === null || value === undefined || value === '') return { date: null, minutes: null, invalid: false };
  if (typeof value === 'number') {
    if (value > 0 && value < 1) return { date: null, minutes: null, invalid: true };
    if (value < 1 || value > 2_958_465) return { date: null, minutes: null, invalid: true };
    const s = excelSerial(value);
    return { date: s.date, minutes: s.minutes, invalid: false };
  }
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return { date: null, minutes: null, invalid: true };
    return { date: iso(value.getFullYear(), value.getMonth() + 1, value.getDate()), minutes: null, invalid: false };
  }
  let text = plain(cellText(value));
  if (!text) return { date: null, minutes: null, invalid: false };
  if (/^\d+(\.\d+)?$/.test(text) && +text > 20000) return parseDateCell(+text, order, today);
  text = text.replace(WEEKDAY_WORD, '');

  const finish = (y: number | null, m: number, d: number, rest: string, disagrees = false): DateCell => {
    const year = y ?? nextYear(m, d, today);
    if (!valid(year, m, d)) return { date: null, minutes: null, invalid: true };
    let minutes: number | null = null;
    const r = rest.replace(/^(t|at|a|à|,)\s*/, '').trim();
    if (r) {
      const t = parseTime(r);
      if (t.invalid) return { date: null, minutes: null, invalid: true };
      minutes = t.minutes;
    }
    return { date: iso(year, m, d), minutes, invalid: false, disagrees };
  };

  let m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ t](.*))?$/);
  if (m) return finish(+m[1], +m[2], +m[3], m[4] ?? '');

  m = text.match(/^(\d{1,2})[/.\-](\d{1,2})(?:[/.\-](\d{2}|\d{4}))?(?:\s+(.*))?$/);
  if (m) {
    const a = +m[1];
    const b = +m[2];
    const y = m[3] ? fullYear(m[3]) : null;
    const e = orderEvidence(text);
    const disagrees = (e === 'dmy' && order === 'mdy') || (e === 'mdy' && order === 'dmy');
    // A value that can only be read one way is read that way, and flagged when it disagrees with its column.
    const useOrder = e === 'dmy' || e === 'mdy' ? e : order;
    return useOrder === 'dmy' ? finish(y, b, a, m[4] ?? '', disagrees) : finish(y, a, b, m[4] ?? '', disagrees);
  }

  // 5 Dec 2026, 5 décembre 2026, 5th of December
  m = text.match(/^(\d{1,2})(?:st|nd|rd|th|er)?\s+(?:of\s+)?([a-z]+)\.?,?(?:\s+(\d{4}))?(?:\s*,?\s+(.*))?$/);
  if (m && MONTH_WORDS[m[2]]) return finish(m[3] ? +m[3] : null, MONTH_WORDS[m[2]], +m[1], m[4] ?? '');

  // December 5, 2026
  m = text.match(/^([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?(?:\s+(\d{4}))?(?:\s*,?\s+(.*))?$/);
  if (m && MONTH_WORDS[m[1]]) return finish(m[3] ? +m[3] : null, MONTH_WORDS[m[1]], +m[2], m[4] ?? '');

  return { date: null, minutes: null, invalid: true };
}

/** A time cell as minutes after midnight: 14:30, 2:30 pm, 9am, 9h30, 9h, or a fraction of a day. */
export function parseTime(value: unknown): { minutes: number | null; invalid: boolean } {
  if (typeof value === 'number') {
    if (value >= 0 && value < 1) return { minutes: Math.round(value * 1440) % 1440, invalid: false };
    return { minutes: null, invalid: true };
  }
  const text = plain(cellText(value)).replace(/\s+/g, '').replace(/\./g, ':');
  if (!text) return { minutes: null, invalid: false };
  const m = text.match(/^(\d{1,2})(?:[:h](\d{2})?)?(?::\d{2})?(am|pm|a\.m\.|p\.m\.)?$/);
  if (!m) return { minutes: null, invalid: true };
  let h = +m[1];
  const min = m[2] ? +m[2] : 0;
  const ap = m[3]?.replace(/\./g, '');
  if (ap && (h < 1 || h > 12)) return { minutes: null, invalid: true };
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  if (h > 23 || min > 59) return { minutes: null, invalid: true };
  return { minutes: h * 60 + min, invalid: false };
}

// ---------------------------------------------------------------------------
// Time zones: the instant a local date and time stand for

const offsetFormat = new Map<string, Intl.DateTimeFormat>();

/** The zone's offset from UTC at an instant, in minutes. */
function zoneOffset(at: number, timeZone: string): number {
  let f = offsetFormat.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    offsetFormat.set(timeZone, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return Math.round((asUtc - at) / 60_000);
}

/** The instant of a calendar date and time in a time zone, built from its parts (never through toISOString). */
export function zonedInstant(date: string, minutes: number, timeZone: string = DEFAULT_TIME_ZONE): Date {
  const [y, m, d] = date.split('-').map(Number);
  const wall = Date.UTC(y, m - 1, d, Math.floor(minutes / 60), minutes % 60);
  let at = wall - zoneOffset(wall, timeZone) * 60_000;
  // Once more, for a day the clocks change.
  at = wall - zoneOffset(at, timeZone) * 60_000;
  return new Date(at);
}

/** The calendar day an instant falls on in a time zone. */
export function zonedDay(at: Date, timeZone: string = DEFAULT_TIME_ZONE): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(at).map((x) => [x.type, x.value])
  );
  return iso(+p.year, +p.month, +p.day);
}

// ---------------------------------------------------------------------------
// Other values

