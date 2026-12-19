// A real month grid, Monday first: whole weeks, with the days of the
// months either side to fill the first and last week. Pure.

export interface GridDay {
  date: Date;
  inMonth: boolean;
}

export function monthGrid(year: number, month: number): GridDay[][] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells = Math.ceil((lead + days) / 7) * 7;
  const all = Array.from({ length: cells }, (_, n) => {
    const date = new Date(year, month, n - lead + 1);
    return { date, inMonth: date.getMonth() === month };
  });
  return Array.from({ length: cells / 7 }, (_, w) => all.slice(w * 7, w * 7 + 7));
}

export const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
