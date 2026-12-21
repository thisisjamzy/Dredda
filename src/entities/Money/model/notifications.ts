// Notifications (design page Settings, sections 5 and 9): what Dredda tells
// you, one notification per situation, written as Dreda stores them
// (core/shared/notifications/types.ts). Pure, tested in
// test/moneyNotifications.test.ts.
//
// At most MAX_NOTIFICATIONS are stored at a time (owner, 20 Dec 2026), so
// a busy month never turns into a stream of writes: the most important
// ones are kept, one that no longer applies is deleted at once (Dreda kept
// resolved ones 30 days), and nothing is written when nothing changed.

import { reconcileNotifications, type NotificationWrite } from '@/src/core/shared/notifications/reconcile';
import { notificationId, SEVERITY_RANK, type NotificationAction, type NotificationDraft, type NotificationSeverity, type NotificationType, type StoredNotification } from '@/src/core/shared/notifications/types';

export const MAX_NOTIFICATIONS = 5;

export interface NotificationInputs {
  now: Date;
  /** Unpaid payments this month: basket items and debt repayments. */
  payments: { key: string; kind: 'item' | 'move' | 'debt'; name: string; date: Date | null; amount: number; overdue: boolean; walletId: string | null; bucketId: string | null; itemId: string | null; debtId: string | null }[];
  /** The wallet that runs short first (Home's moneyToMove). */
  short: { toId: string; fromId: string; amount: number; by: Date; bills: number } | null;
  /** When the last entry was made, or null for none yet. */
  lastEntry: Date | null;
  /** The forecast's first month below the cushion. */
  belowCushion: { month: string; lowest: number; belowZero: boolean } | null;
  /** Expected income past its day with nothing received (Dreda's incomePrompts). */
  lateIncome?: { key: string; name: string; due: Date; amount: number; walletId: string | null; bucketId: string; itemId: string }[];
  walletName: (id: string | null) => string;
  money: (n: number) => string;
}

const DAY = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const daysBetween = (a: Date, b: Date) => Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY);
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LONG_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = (d: Date) => `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** "today", "tomorrow", "on Friday" (this week), else "on Wed 30 Dec". */
function whenWords(due: Date, now: Date): string {
  const n = daysBetween(now, due);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n > 1 && n < 7) return `on ${LONG_DAYS[due.getDay()]}`;
  return `on ${shortDate(due)}`;
}

/** Payments due within this many days remind. */
export const DUE_SOON_DAYS = 3;
/** No entry for this many days asks you to count your wallets. */
export const QUIET_DAYS = 4;

function draft(type: NotificationType, severity: NotificationSeverity, key: string, title: string, body: string, primary: NotificationAction | null, secondary: NotificationAction[] = []): NotificationDraft {
  return {
    type,
    module: 'money',
    severity,
    dedupeKey: key,
    groupKey: key,
    title,
    body,
    items: [{ key, entityType: 'line', entityId: key, label: title, amount: null, date: null, action: primary }],
    primaryAction: primary,
    secondaryActions: secondary,
    expiresAt: null,
  };
}

const query = (o: Record<string, string | number | null>) =>
  Object.entries(o)
    .filter(([, v]) => v !== null && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join('&');

/** Every notification that applies now, most important first. */
export function notificationDrafts(f: NotificationInputs): NotificationDraft[] {
  const out: NotificationDraft[] = [];
  const pay = (p: NotificationInputs['payments'][number]) =>
    p.kind === 'debt'
      ? `/new?${query({ type: 'debt', debt: p.debtId, amount: Math.round(p.amount) })}`
      : `/new?${query({ type: 'expense', basket: p.bucketId, item: p.itemId, wallet: p.walletId, amount: Math.round(p.amount) })}`;

  for (const p of f.payments) {
    if (!p.date || p.kind === 'move') continue;
    const debt = p.kind === 'debt';
    const from = p.walletId ? ` from ${f.walletName(p.walletId)}` : '';
    if (p.overdue) {
      out.push(
        draft(debt ? 'debt_payment_late' : 'payment_overdue', 'urgent', `overdue:${p.key}`, `${p.name} is overdue`, `${f.money(p.amount)} was due on ${shortDate(p.date)}`, { label: 'Mark paid', route: pay(p) }, [
          { label: debt ? 'Open debt' : 'Ready to pay', route: debt ? `/debts/${p.debtId}` : '/payments' },
        ]),
      );
      continue;
    }
    const days = daysBetween(f.now, p.date);
    if (days >= 0 && days <= DUE_SOON_DAYS)
      out.push(
        draft(debt ? 'debt_payment_due' : 'payment_due_soon', 'warning', `due:${p.key}`, `${p.name} is due ${whenWords(p.date, f.now)}`, `${f.money(p.amount)}${from}`, { label: 'Mark paid', route: pay(p) }, [
          { label: debt ? 'Open debt' : 'Ready to pay', route: debt ? `/debts/${p.debtId}` : '/payments' },
        ]),
      );
  }

  if (f.short) {
    const s = f.short;
    out.push(
      draft(
        'must_haves_short',
        'urgent',
        `short:${s.toId}:${dayKey(s.by)}`,
        `${f.walletName(s.toId)} is short`,
        `Move ${f.money(s.amount)} before ${shortDate(s.by)} to cover ${s.bills} ${s.bills === 1 ? 'bill' : 'bills'}`,
        { label: 'Record a move', route: `/new?${query({ type: 'transfer', from: s.fromId, to: s.toId, amount: Math.ceil(s.amount) })}` },
      ),
    );
  }

  if (f.belowCushion) {
    const b = f.belowCushion;
    out.push(
      draft(b.belowZero ? 'forecast_below_zero' : 'forecast_below_cushion', b.belowZero ? 'urgent' : 'warning', `forecast:${b.month}`, b.belowZero ? `You run out of money in ${b.month}` : `You drop below your cushion in ${b.month}`, `The lowest point is ${f.money(b.lowest)}`, {
        label: 'See the forecast',
        route: '/forecast',
      }),
    );
  }

  // "Shop sales came in?": one for each expected income that is late. Not yet is the menu's Snooze.
  for (const i of f.lateIncome ?? []) {
    const into = i.walletId ? ` into ${f.walletName(i.walletId)}` : '';
    out.push(
      draft('income_late', 'warning', `income_late:${i.key}`, `${i.name} came in?`, `${f.money(i.amount)} was expected on ${shortDate(i.due)}${into}`, {
        label: 'Record it',
        route: `/new?${query({ type: 'income', basket: i.bucketId, item: i.itemId, wallet: i.walletId, amount: Math.round(i.amount) })}`,
      }, [{ label: 'Open budget', route: '/budget' }]),
    );
  }

  const quiet = f.lastEntry ? daysBetween(f.lastEntry, f.now) : null;
  if (quiet !== null && quiet >= QUIET_DAYS)
    out.push(draft('reconcile_mismatch', 'info', `quiet:${dayKey(f.lastEntry!)}`, `Nothing added for ${quiet} days`, 'Count your wallets so nothing goes missing', { label: 'Reconcile', route: '/settings/reconcile' }));

  return out;
}

/** How long a message such as "Import finished" stays. */
export const MESSAGE_DAYS = 3;

/** "Import finished": a message, not a condition, so it stays until it expires. */
export function importFinishedDraft(batchId: string, added: number, now: Date): NotificationDraft {
  const d = draft('import_finished', 'positive', `import:${batchId}`, 'Import finished', `${added} ${added === 1 ? 'entry was' : 'entries were'} added from your file`, { label: 'See them', route: '/transactions' });
  return { ...d, module: 'system', expiresAt: new Date(now.getTime() + MESSAGE_DAYS * DAY) };
}

/** The order they are kept and shown in: most urgent first, then the soonest key, keeping what is already stored on a tie. */
function rank(drafts: NotificationDraft[], stored: Set<string>): NotificationDraft[] {
  return drafts
    .map((d, i) => ({ d, i }))
    .sort((a, b) => SEVERITY_RANK[a.d.severity] - SEVERITY_RANK[b.d.severity] || Number(stored.has(notificationId(b.d.groupKey))) - Number(stored.has(notificationId(a.d.groupKey))) || a.i - b.i)
    .map((x) => x.d);
}

/**
 * The writes that bring the stored notifications in line with what applies,
 * keeping at most MAX_NOTIFICATIONS. Muted types are never created. Dreda's
 * reconcileNotifications decides each change; here a notification that no
 * longer applies, or no longer makes the five, is deleted instead of kept.
 */
export function notificationWrites(existing: StoredNotification[], conditions: NotificationDraft[], muted: NotificationType[], now: Date): NotificationWrite[] {
  const stored = new Set(existing.filter((n) => !n.resolvedAt).map((n) => n.id));
  // Messages are not rebuilt by the rules: one still in date keeps its place among the five.
  const messages = existing
    .filter((n) => !n.resolvedAt && n.expiresAt && n.expiresAt > now && !conditions.some((d) => d.groupKey === n.groupKey))
    .map(({ type, module, severity, dedupeKey, groupKey, title, body, items, primaryAction, secondaryActions, expiresAt }): NotificationDraft => ({ type, module, severity, dedupeKey, groupKey, title, body, items, primaryAction, secondaryActions, expiresAt }));
  const drafts = [...conditions, ...messages];
  const allowed = drafts.filter((d) => !muted.includes(d.type) || stored.has(notificationId(d.groupKey)));
  const kept = rank(allowed, stored).slice(0, MAX_NOTIFICATIONS);
  const keptIds = new Set(kept.map((d) => notificationId(d.groupKey)));
  const writes: NotificationWrite[] = [];
  const deleted = new Set<string>();
  const remove = (id: string) => {
    if (deleted.has(id)) return;
    deleted.add(id);
    writes.push({ op: 'delete', id });
  };
  // Resolved ones (left by Dreda's rules) and ones that no longer make the five go.
  for (const n of existing) if (n.resolvedAt || !keptIds.has(n.id)) remove(n.id);
  const live = existing.filter((n) => !deleted.has(n.id));
  for (const w of reconcileNotifications(live, kept, { muted }, now)) {
    // Dreda would mark it resolved and keep it; Dredda deletes it.
    if (w.op === 'update' && w.data.resolvedAt) remove(w.id);
    else if (w.op !== 'delete') writes.push(w);
  }
  return writes;
}

/** What is stored after the writes: for the tests, and to show the result before the next read. */
export function afterWrites(existing: StoredNotification[], writes: NotificationWrite[]): StoredNotification[] {
  const byId = new Map(existing.map((n) => [n.id, n]));
  for (const w of writes) {
    if (w.op === 'delete') byId.delete(w.id);
    else if (w.op === 'create') byId.set(w.id, w.data);
    else byId.set(w.id, { ...byId.get(w.id)!, ...w.data });
  }
  return [...byId.values()];
}

// ---- The inbox ----

/** What a notification's menu mutes: "Mute bill reminders". */
export const MUTE_GROUPS: { label: string; types: NotificationType[] }[] = [
  { label: 'bill reminders', types: ['payment_due_soon', 'payment_overdue'] },
  { label: 'debt reminders', types: ['debt_payment_due', 'debt_payment_late'] },
  { label: 'short wallet warnings', types: ['must_haves_short'] },
  { label: 'forecast warnings', types: ['forecast_below_cushion', 'forecast_below_zero'] },
  { label: 'reminders to count your wallets', types: ['reconcile_mismatch'] },
  { label: 'late income reminders', types: ['income_late'] },
  { label: 'import messages', types: ['import_finished'] },
];
export const muteGroupOf = (t: NotificationType) => MUTE_GROUPS.find((g) => g.types.includes(t)) ?? { label: 'these notifications', types: [t] };

/** Shown now: not snoozed, not archived. Newest first. */
export const showing = (all: StoredNotification[], now: Date) =>
  all.filter((n) => !n.resolvedAt && !n.archivedAt && !(n.snoozedUntil && n.snoozedUntil > now)).sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

/** "09:00" today, "Mon" this week, else "12 Dec". */
export function stampWords(at: Date, now: Date): string {
  const n = daysBetween(at, now);
  if (n === 0) return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  if (n < 7) return WEEKDAYS[at.getDay()];
  return `${at.getDate()} ${MONTHS[at.getMonth()]}`;
}

/** Snooze until tomorrow morning, or for a week. */
export function snoozeUntil(choice: 'tomorrow' | 'week', now: Date): Date {
  const d = startOfDay(now);
  d.setDate(d.getDate() + (choice === 'tomorrow' ? 1 : 7));
  d.setHours(8);
  return d;
}
