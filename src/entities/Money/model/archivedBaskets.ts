// Archived baskets (design page Settings, section 8). Pure.

export interface ArchivedBasket {
  id: string;
  name: string;
  /** "One time" or "Every month". */
  repeats: 'once' | 'monthly';
  /** When it was archived: the basket's last change, as Dreda keeps no separate date. */
  archivedOn: Date | null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "One time, archived on 2 Nov 2026" */
export function archivedLine(b: ArchivedBasket): string {
  const how = b.repeats === 'monthly' ? 'Every month' : 'One time';
  const d = b.archivedOn;
  return d ? `${how}, archived on ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : `${how}, archived`;
}

/** Dreda's repeats field, else its kind: a Fixed basket repeats. */
export const repeatsOf = (repeats: string | null | undefined, kind: string | null | undefined): ArchivedBasket['repeats'] =>
  repeats === 'monthly' || (!repeats && kind === 'Fixed') ? 'monthly' : 'once';

/** Newest archived first, then by name. */
export const byArchived = (a: ArchivedBasket, b: ArchivedBasket) => (b.archivedOn?.getTime() ?? 0) - (a.archivedOn?.getTime() ?? 0) || a.name.localeCompare(b.name);
