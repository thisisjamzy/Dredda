// Small date helpers used across Dredda. Pure.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Sep": three letters always (en-GB would write "Sept"). */
export function shortMonth(d: Date): string {
  return MONTHS[d.getMonth()];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-12-15", local time. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "15 Dec 2026" */
export function dayMonthYear(d: Date): string {
  return `${d.getDate()} ${shortMonth(d)} ${d.getFullYear()}`;
}

/** "09:12" */
export function clockTime(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "15 Dec", with the year only when it is not this year: "18 Nov 2025". */
export function shortDate(d: Date, now: Date): string {
  return d.getFullYear() === now.getFullYear() ? `${d.getDate()} ${shortMonth(d)}` : dayMonthYear(d);
}
