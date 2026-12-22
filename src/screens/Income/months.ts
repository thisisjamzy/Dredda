import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { monthWord, type MonthChoice } from '@/src/entities/Money';

/** The months the card offers, with how far each is from now. */
export function plainChoices(choices: MonthChoice[], now: Date): MonthChoice[] {
  const current = monthKeyOf(now);
  return choices.map((c) => ({ ...c, label: monthWord(c.month, true), line: c.month === current ? 'This month' : c.month > current ? 'Next month' : 'Past month' }));
}
