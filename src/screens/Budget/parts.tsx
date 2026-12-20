import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { monthWord, type MonthChoice } from '@/src/entities/Money';

export { MenuRow, PageHead } from '@/src/widgets/PageHeader';

/** The months a page's picker offers, with how far each is from now. */
export function plainChoices(choices: MonthChoice[], now: Date, months: (m: string) => boolean = () => true): MonthChoice[] {
  const current = monthKeyOf(now);
  return choices.filter((c) => months(c.month)).map((c) => ({ ...c, label: monthWord(c.month, true), line: c.month === current ? 'This month' : c.month > current ? 'Next month' : 'Past month' }));
}
