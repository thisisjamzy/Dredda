// Changing a list's sort and filters, and what their chips say. Works on
// Dreda's list engine (src/core/shared/listQuery/engine.ts). Pure.

import {
  defaultOperator,
  directionLabels,
  hasValue,
  newId,
  OPERATOR_LABEL,
  valueless,
  type DateValue,
  type FieldDef,
  type ListQuery,
  type Operator,
  type Rule,
  type Sort,
} from '@/src/core/shared/listQuery/engine';
import { periodLabel } from './periods';

/** Operators offered for a field: the design's, in its order. */
export function operatorsFor(type: FieldDef<unknown>['type']): Operator[] {
  switch (type) {
    case 'select':
      return ['any_of', 'none_of', 'is_empty'];
    case 'text':
      return ['contains', 'not_contains', 'is', 'is_not', 'starts_with', 'is_empty', 'is_not_empty'];
    case 'date':
      return ['within', 'is', 'before', 'after', 'on_or_before', 'on_or_after'];
    case 'checkbox':
      return ['checked', 'unchecked'];
    default:
      return ['gte', 'lte', 'eq', 'ne', 'gt', 'lt', 'between'];
  }
}

/** Words, never symbols: "is at least", not "≥". */
const NUMBER_WORDS: Partial<Record<Operator, string>> = {
  eq: 'is',
  ne: 'is not',
  gt: 'is more than',
  lt: 'is less than',
  gte: 'is at least',
  lte: 'is at most',
  between: 'is between',
};

export function operatorLabel(op: Operator): string {
  return NUMBER_WORDS[op] ?? OPERATOR_LABEL[op];
}

export function addRule<T>(query: ListQuery, field: FieldDef<T>): { query: ListQuery; ruleId: string } {
  const rule: Rule = { id: newId('r'), kind: 'rule', field: field.id, op: defaultOperator(field.type), value: field.type === 'select' ? [] : null };
  return { query: { ...query, filters: [...query.filters, rule] }, ruleId: rule.id };
}

export function updateRule(query: ListQuery, id: string, change: Partial<Rule>): ListQuery {
  return { ...query, filters: query.filters.map((r) => (r.id === id ? { ...r, ...change } : r)) };
}

/** A new operator keeps the value when it still fits. */
export function changeOperator(query: ListQuery, rule: Rule, op: Operator, type: FieldDef<unknown>['type']): ListQuery {
  const keep = !valueless(op) && (type !== 'currency' && type !== 'number' ? true : (op === 'between') === Array.isArray(rule.value));
  return updateRule(query, rule.id, { op, value: keep ? rule.value : type === 'select' ? [] : null });
}

export function removeRule(query: ListQuery, id: string): ListQuery {
  return { ...query, filters: query.filters.filter((r) => r.id !== id) };
}

/** Rules with nothing chosen yet are dropped once their editor closes. */
export function dropEmpty(query: ListQuery): ListQuery {
  const kept = query.filters.filter(hasValue);
  return kept.length === query.filters.length ? query : { ...query, filters: kept };
}

export function setSort(query: ListQuery, index: number, change: Partial<Sort>): ListQuery {
  return { ...query, sorts: query.sorts.map((s, i) => (i === index ? { ...s, ...change } : s)) };
}

export function addSort<T>(query: ListQuery, fields: FieldDef<T>[]): ListQuery {
  const used = new Set(query.sorts.map((s) => s.field));
  const next = fields.find((f) => f.sortable !== false && !used.has(f.id));
  return next ? { ...query, sorts: [...query.sorts, { id: newId('s'), field: next.id, dir: next.type === 'date' ? 'desc' : 'asc' }] } : query;
}

export function removeSort(query: ListQuery, index: number): ListQuery {
  return { ...query, sorts: query.sorts.filter((_, i) => i !== index) };
}

/** "Date, newest first"; "Date, newest first +1" with more. */
export function sortLabel<T>(query: ListQuery, fields: FieldDef<T>[]): string {
  const first = query.sorts[0];
  const field = first && fields.find((f) => f.id === first.field);
  if (!first || !field) return 'Sort';
  const dir = directionLabels(field)[first.dir].toLowerCase();
  return `${field.label}, ${dir}${query.sorts.length > 1 ? ` +${query.sorts.length - 1}` : ''}`;
}

/** What a filter's chip says: the chosen names, a period, or the rule in words. */
export function ruleLabel<T>(rule: Rule, field: FieldDef<T> | undefined, now: Date, money: (n: number) => string): string {
  if (!field) return 'Filter';
  if (!hasValue(rule)) return field.label;
  const op = operatorLabel(rule.op);
  if (valueless(rule.op)) return `${field.label} ${op}`;
  if (field.type === 'select') {
    const names = (rule.value as string[]).map((v) => field.options?.find((o) => o.value === v)?.label ?? v);
    const shown = names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0];
    return rule.op === 'none_of' ? `Not ${shown}` : shown;
  }
  if (field.type === 'date') {
    const period = periodLabel(rule.value as DateValue, now);
    return rule.op === 'within' || rule.op === 'is' ? period : `${field.label} ${op} ${period}`;
  }
  if (field.type === 'currency' || field.type === 'number') {
    const v = rule.value;
    return Array.isArray(v) ? `${field.label} ${money(Number(v[0]))} to ${money(Number(v[1]))}` : `${field.label} ${op} ${money(Number(v))}`;
  }
  return `${field.label} ${op} "${String(rule.value)}"`;
}
