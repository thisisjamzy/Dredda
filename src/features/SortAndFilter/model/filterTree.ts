// Filter groups (build brief C1): filters joined by "and", a group of them
// joined by "or", and each joining word a choice. The tree is saved as
// `filterTree`; Dreda's flat `filters` keep the top level when it is joined
// by "and", so Dreda still narrows the list the same way. Pure.

import { defaultOperator, hasValue, isFilterGroup, newId, valueless, type FieldDef, type FilterGroup, type FilterTree, type Join, type ListQuery, type Operator, type Rule } from '@/src/core/shared/listQuery/engine';
import { ruleLabel } from './rules';

/** The query's filters as a tree: the saved one, or the flat filters joined by "and". */
export const treeOf = (query: ListQuery): FilterTree => query.filterTree ?? { join: 'and', items: query.filters };

/** A tree back into the query. With no group and "and" at the top it is plain flat filters again. */
export function withTree(query: ListQuery, tree: FilterTree): ListQuery {
  const items = tree.items;
  const flat = items.every((x) => !isFilterGroup(x)) && tree.join === 'and';
  const top = items.filter((x): x is Rule => !isFilterGroup(x));
  return { ...query, advanced: null, filters: tree.join === 'and' ? top : [], filterTree: flat ? null : { join: tree.join, items } };
}

const blankRule = <T>(field: FieldDef<T>): Rule => ({ id: newId('r'), kind: 'rule', field: field.id, op: defaultOperator(field.type) as Operator, value: field.type === 'select' ? [] : null });

/** "Add a filter group": a box joined by "or", with one filter to start. */
export function addGroup<T>(query: ListQuery, field: FieldDef<T>): ListQuery {
  const tree = treeOf(query);
  const group: FilterGroup = { id: newId('g'), join: 'or', items: [blankRule(field)] };
  return withTree(query, { ...tree, items: [...tree.items, group] });
}

/** "Add a filter" (groupId null) or "Add a filter to this group". */
export function addTreeRule<T>(query: ListQuery, field: FieldDef<T>, groupId: string | null): ListQuery {
  const tree = treeOf(query);
  const rule = blankRule(field);
  if (!groupId) return withTree(query, { ...tree, items: [...tree.items, rule] });
  return withTree(query, { ...tree, items: tree.items.map((x) => (isFilterGroup(x) && x.id === groupId ? { ...x, items: [...x.items, rule] } : x)) });
}

const mapRules = (tree: FilterTree, fn: (r: Rule) => Rule | null): FilterTree => ({
  ...tree,
  items: tree.items
    .map((x) => {
      if (!isFilterGroup(x)) return fn(x);
      const items = x.items.map(fn).filter((r): r is Rule => r !== null);
      return items.length ? { ...x, items } : null;
    })
    .filter((x): x is Rule | FilterGroup => x !== null),
});

export function updateTreeRule(query: ListQuery, id: string, change: Partial<Rule>): ListQuery {
  return withTree(query, mapRules(treeOf(query), (r) => (r.id === id ? { ...r, ...change } : r)));
}

/** Choosing another field starts that filter afresh. */
export function changeTreeField<T>(query: ListQuery, id: string, field: FieldDef<T>): ListQuery {
  return withTree(query, mapRules(treeOf(query), (r) => (r.id === id ? { ...blankRule(field), id } : r)));
}

/** A new operator keeps the value when it still fits. */
export function changeTreeOperator(query: ListQuery, rule: Rule, op: Operator, type: FieldDef<unknown>['type']): ListQuery {
  const keep = !valueless(op) && (type !== 'currency' && type !== 'number' ? true : (op === 'between') === Array.isArray(rule.value));
  return updateTreeRule(query, rule.id, { op, value: keep ? rule.value : type === 'select' ? [] : null });
}

/** Remove (×) on a filter; a group left empty goes with it. */
export function removeTreeRule(query: ListQuery, id: string): ListQuery {
  return withTree(query, mapRules(treeOf(query), (r) => (r.id === id ? null : r)));
}

export function removeGroup(query: ListQuery, groupId: string): ListQuery {
  const tree = treeOf(query);
  return withTree(query, { ...tree, items: tree.items.filter((x) => !(isFilterGroup(x) && x.id === groupId)) });
}

/** The joining word of the top level (groupId null) or of one group. */
export function setJoin(query: ListQuery, groupId: string | null, join: Join): ListQuery {
  const tree = treeOf(query);
  if (!groupId) return withTree(query, { ...tree, join });
  return withTree(query, { ...tree, items: tree.items.map((x) => (isFilterGroup(x) && x.id === groupId ? { ...x, join } : x)) });
}

/** "Clear all". */
export const clearTree = (query: ListQuery): ListQuery => ({ ...query, filters: [], advanced: null, filterTree: null });

/** Filters with nothing chosen are dropped once the panel closes. */
export function dropEmptyTree(query: ListQuery): ListQuery {
  if (!query.filterTree) return query;
  return withTree(query, mapRules(query.filterTree, (r) => (hasValue(r) ? r : null)));
}

/** A filter's words for the whole-rule chip: the chosen names, or its own chip text. */
function words<T>(rule: Rule, fields: FieldDef<T>[], now: Date, money: (n: number) => string): string {
  const field = fields.find((f) => f.id === rule.field);
  if (field?.type === 'select' && Array.isArray(rule.value) && rule.value.length) {
    const names = (rule.value as string[]).map((v) => field.options?.find((o) => o.value === v)?.label ?? v);
    const joined = names.join(' or ');
    return rule.op === 'none_of' || rule.op === 'is_not' ? `not ${joined}` : joined;
  }
  return ruleLabel(rule, field, now, money);
}

/** The bar's one chip for the whole rule: "Not planned, and MTN Mobile Money or Cash bag". */
export function treeLabel<T>(query: ListQuery, fields: FieldDef<T>[], now: Date, money: (n: number) => string): string {
  const tree = treeOf(query);
  const parts = tree.items
    .map((x) => {
      if (!isFilterGroup(x)) return hasValue(x) ? words(x, fields, now, money) : '';
      return x.items
        .filter(hasValue)
        .map((r) => words(r, fields, now, money))
        .join(` ${x.join} `);
    })
    .filter(Boolean);
  return parts.map((p, i) => (i === 0 ? p : `${tree.join} ${p}`)).join(', ') || 'Filters';
}

/** The phone's shorter chip: "2 filters, one is a group". */
export function treeShortLabel(query: ListQuery): string {
  const tree = treeOf(query);
  const n = tree.items.length;
  const groups = tree.items.filter(isFilterGroup).length;
  const count = `${n} ${n === 1 ? 'filter' : 'filters'}`;
  if (!groups) return count;
  return `${count}, ${groups === 1 ? (n === 1 ? 'a group' : 'one is a group') : `${groups} are groups`}`;
}
