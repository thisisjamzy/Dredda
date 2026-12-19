import type { LucideIcon } from 'lucide-react';
import type { FieldDef, ListQuery } from '@/src/core/shared/listQuery/engine';

/** What the controls need from useListQuery (src/core/shared/listQuery). */
export interface ListControl<T> {
  query: ListQuery;
  setQuery: (next: ListQuery | ((q: ListQuery) => ListQuery)) => void;
  fields: FieldDef<T>[];
}

export interface FieldLook {
  /** An icon per field id. */
  icons: Record<string, LucideIcon>;
  /** A second line under a choice, such as a wallet's balance. */
  hint?: (fieldId: string, value: string) => string | undefined;
  /** How an amount reads on a chip. */
  money: (n: number) => string;
  /** Today, for date choices. */
  now: Date;
}
