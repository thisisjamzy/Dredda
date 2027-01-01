// Planned, not planned, an emergency; expected or unexpected (build brief
// B2, James's rule of 21 December 2026). An expense is planned when it pays
// a basket item, as Dreda decides; one that is not planned may be marked an
// emergency, which still counts as not planned and carries an asterisk.
// Income is expected when it is on a basket item. Pure; tested in
// test/moneyBudgetKind.test.ts.

export type BudgetKind = 'planned' | 'notPlanned' | 'emergency' | 'expected' | 'unexpected';

export const BUDGET_KIND_LABEL: Record<BudgetKind, string> = {
  planned: 'Planned',
  notPlanned: 'Not planned',
  emergency: 'Not planned*',
  expected: 'Expected',
  unexpected: 'Unexpected',
};

/** Details say it in full. */
export const BUDGET_KIND_LONG: Record<BudgetKind, string> = {
  planned: 'Planned',
  notPlanned: 'Not planned',
  emergency: 'Unplanned, an emergency',
  expected: 'Expected',
  unexpected: 'Unexpected',
};

export interface KindFacts {
  /** 'expense', 'income' or anything else (savings, transfers have no kind). */
  kind: string;
  inBasket: boolean;
  emergency?: boolean;
  /** An entry of a debt is its own kind: neither planned nor not planned. */
  debt?: string | null;
}

/** The kind of one entry, or null for savings and transfers. */
export function budgetKindOf(f: KindFacts): BudgetKind | null {
  if (f.debt) return null;
  if (f.kind === 'expense') return f.inBasket ? 'planned' : f.emergency ? 'emergency' : 'notPlanned';
  if (f.kind === 'income') return f.inBasket ? 'expected' : 'unexpected';
  return null;
}

/** The Transactions filter "Kind". Emergencies only narrows Not planned. */
export type KindFilter = 'planned' | 'notPlanned' | 'emergencies' | 'expected' | 'unexpected';

export const KIND_FILTERS: { value: KindFilter; label: string }[] = [
  { value: 'planned', label: 'Planned' },
  { value: 'notPlanned', label: 'Not planned' },
  { value: 'emergencies', label: 'Emergencies only' },
  { value: 'expected', label: 'Expected income' },
  { value: 'unexpected', label: 'Unexpected income' },
];

const isKindFilter = (v: string): v is KindFilter => KIND_FILTERS.some((k) => k.value === v);

/** Reads the kinds from a list query ("planned,emergencies"); unknown words are dropped. */
export const kindsOfQuery = (v: string | null | undefined): KindFilter[] => (v ? v.split(',').filter(isKindFilter) : []);

/** Whether an entry passes the chosen kinds. None chosen: every entry. */
export function passesKinds(f: KindFacts, chosen: KindFilter[]): boolean {
  if (chosen.length === 0) return true;
  const k = budgetKindOf(f);
  if (!k) return false;
  const emergenciesOnly = chosen.includes('emergencies');
  const wants = (x: KindFilter) => chosen.includes(x);
  if (k === 'planned') return wants('planned');
  if (k === 'expected') return wants('expected');
  if (k === 'unexpected') return wants('unexpected');
  // Not planned, with or without the asterisk.
  if (emergenciesOnly) return k === 'emergency';
  return wants('notPlanned');
}

/** Unplanned spending split into ordinary and emergency. */
export interface UnplannedSplit {
  total: number;
  emergency: number;
  /** 0 to 1: the emergency part of the total. */
  share: number;
}

export function unplannedSplit(rows: { amount: number; emergency?: boolean }[]): UnplannedSplit {
  const total = rows.reduce((s, r) => s + Math.abs(r.amount), 0);
  const emergency = rows.filter((r) => r.emergency).reduce((s, r) => s + Math.abs(r.amount), 0);
  return { total, emergency, share: total > 0 ? emergency / total : 0 };
}

/** The rainy day suggestion: the average emergency spend of whole months,
 *  rounded to 500. Months with none count as nought; no months, nought. */
export function emergencyAverage(byMonth: number[]): number {
  if (byMonth.length === 0) return 0;
  const avg = byMonth.reduce((s, n) => s + n, 0) / byMonth.length;
  return Math.round(avg / 500) * 500;
}
