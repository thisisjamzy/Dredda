// Categories (Dreda's users/{uid}/categories): what an entry is for, kept
// apart by money type. Anyone can add one, or say what one covers, at any
// time: from Settings and from every place a category is picked. Pure,
// tested in test/moneyCategories.test.ts.

export type CategoryType = 'Expense' | 'Income' | 'Savings';

export interface CategoryChoice {
  id: string;
  name: string;
  type: CategoryType;
  /** What it covers, in the person's own words (Dreda's `notes`). */
  notes: string;
}

export const CATEGORY_TYPES: { value: CategoryType; label: string; plural: string }[] = [
  { value: 'Expense', label: 'Spending', plural: 'Spending' },
  { value: 'Income', label: 'Money in', plural: 'Money in' },
  { value: 'Savings', label: 'Savings', plural: 'Savings' },
];

export const typeWord = (t: CategoryType) => CATEGORY_TYPES.find((x) => x.value === t)!.label.toLowerCase();

/** The longest name and explanation kept. */
export const NAME_MAX = 40;
export const NOTES_MAX = 200;

const same = (a: string, b: string) => a.trim().toLocaleLowerCase('en-GB') === b.trim().toLocaleLowerCase('en-GB');

/** What stops a category being saved, or null. Two of the same type can't share a name. */
export function categoryProblem(name: string, type: CategoryType, existing: Pick<CategoryChoice, 'id' | 'name' | 'type'>[], selfId: string | null = null): string | null {
  const n = name.trim();
  if (!n) return 'Give it a name.';
  if (n.length > NAME_MAX) return `Keep the name to ${NAME_MAX} letters or fewer.`;
  const twin = existing.find((c) => c.id !== selfId && c.type === type && same(c.name, n));
  return twin ? `You already have a ${typeWord(type)} category called ${twin.name}.` : null;
}

/** The fields saved, tidied: Dreda's shape. */
export function categoryInput(name: string, type: CategoryType, notes: string) {
  return { name: name.trim(), transactionType: type, notes: notes.trim().slice(0, NOTES_MAX) };
}

/** Settings' list: each type in turn, names in order, with how many entries use each. */
export function categoryGroups<T extends CategoryChoice>(all: T[], used: Record<string, number> = {}): { type: CategoryType; label: string; rows: (T & { used: number })[] }[] {
  return CATEGORY_TYPES.map((t) => ({
    type: t.value,
    label: t.plural,
    rows: all
      .filter((c) => c.type === t.value)
      .sort((a, b) => a.name.localeCompare(b.name, 'en-GB'))
      .map((c) => ({ ...c, used: used[c.id] ?? 0 })),
  }));
}

/** The picker's list: the ones saved, plus any made here that the next read hasn't brought yet. */
export function withMade<T extends { id: string }>(list: T[], made: T[]): T[] {
  const ids = new Set(list.map((c) => c.id));
  return [...list, ...made.filter((c) => !ids.has(c.id))];
}
