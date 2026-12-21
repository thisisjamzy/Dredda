// Notifications: the design's words, and never more than five stored.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterWrites, MAX_NOTIFICATIONS, notificationDrafts, notificationWrites, showing, snoozeUntil, stampWords, type NotificationInputs } from '../src/entities/Money/model/notifications';

const now = new Date(2026, 11, 15, 10); // Tue 15 Dec 2026
const at = (d: number) => new Date(2026, 11, d, 9);
const base: NotificationInputs = {
  now,
  payments: [],
  short: null,
  lastEntry: now,
  belowCushion: null,
  walletName: (id) => ({ mtn: 'MTN Mobile Money', everyday: 'Everyday' })[id ?? ''] ?? 'A wallet',
  money: (n) => String(n),
};
const pay = (key: string, day: number, overdue = false, kind: 'item' | 'debt' = 'item') => ({ key, kind, name: key, date: at(day), amount: 1000, overdue, walletId: 'mtn', bucketId: 'b', itemId: key, debtId: kind === 'debt' ? 'd1' : null });

test('the design: due on Friday, short wallet, quiet days, cushion', () => {
  const d = notificationDrafts({
    ...base,
    payments: [{ ...pay('Electricity', 18), amount: 12000 }, { ...pay('Sewing machine', 12, true, 'debt'), amount: 5000 }],
    short: { toId: 'mtn', fromId: 'everyday', amount: 26000, by: new Date(2026, 11, 30), bills: 4 },
    lastEntry: at(11),
    belowCushion: { month: 'May', lowest: 75000, belowZero: false },
  });
  const words = d.map((x) => `${x.title} / ${x.body} / ${x.primaryAction?.label}`);
  assert.deepEqual(words, [
    'Electricity is due on Friday / 12000 from MTN Mobile Money / Mark paid',
    'Sewing machine is overdue / 5000 was due on Sat 12 Dec / Mark paid',
    'MTN Mobile Money is short / Move 26000 before Wed 30 Dec to cover 4 bills / Record a move',
    'You drop below your cushion in May / The lowest point is 75000 / See the forecast',
    'Nothing added for 4 days / Count your wallets so nothing goes missing / Reconcile',
  ]);
  assert.equal(d[1].secondaryActions[0].label, 'Open debt');
  assert.equal(d[2].primaryAction?.route, '/new?type=transfer&from=everyday&to=mtn&amount=26000');
  assert.equal(d[0].primaryAction?.route, '/new?type=expense&basket=b&item=Electricity&wallet=mtn&amount=12000');
});

test('never more than five stored, the most urgent kept', () => {
  const many = notificationDrafts({ ...base, payments: [...Array.from({ length: 8 }, (_, i) => pay(`soon${i}`, 16)), pay('late', 10, true)] });
  assert.equal(many.length, 9);
  const writes = notificationWrites([], many, [], now);
  const stored = afterWrites([], writes);
  assert.equal(stored.length, MAX_NOTIFICATIONS);
  assert.ok(stored.some((n) => n.title === 'late is overdue'));
  // Nothing changed: nothing written.
  assert.equal(notificationWrites(stored, many, [], now).length, 0);
  // A new urgent one pushes out a due-soon one: one delete, one create, still five.
  const more = notificationDrafts({ ...base, payments: [...Array.from({ length: 8 }, (_, i) => pay(`soon${i}`, 16)), pay('late', 10, true), pay('later', 11, true)] });
  const w2 = notificationWrites(stored, more, [], now);
  assert.deepEqual(w2.map((w) => w.op).sort(), ['create', 'delete']);
  assert.equal(afterWrites(stored, w2).length, MAX_NOTIFICATIONS);
});

test('one that no longer applies is deleted; muted types are not created', () => {
  const two = notificationDrafts({ ...base, payments: [pay('a', 16), pay('b', 17)] });
  const stored = afterWrites([], notificationWrites([], two, [], now));
  const w = notificationWrites(stored, two.slice(0, 1), [], now);
  assert.deepEqual(w, [{ op: 'delete', id: stored.find((n) => n.title.startsWith('b'))!.id }]);
  assert.equal(notificationWrites([], two, ['payment_due_soon'], now).length, 0);
  // A resolved one left by Dreda is cleared out.
  const old = { ...stored[0], resolvedAt: at(1) };
  assert.deepEqual(notificationWrites([old], [], [], now), [{ op: 'delete', id: old.id }]);
});

test('the inbox: snoozed and archived ones are hidden, times read as drawn', () => {
  const stored = afterWrites([], notificationWrites([], notificationDrafts({ ...base, payments: [pay('a', 16), pay('b', 17)] }), [], now));
  const snoozed = [{ ...stored[0], snoozedUntil: snoozeUntil('tomorrow', now) }, stored[1]];
  assert.equal(showing(snoozed, now).length, 1);
  assert.equal(snoozeUntil('week', now).getDate(), 22);
  assert.deepEqual([stampWords(new Date(2026, 11, 15, 9, 0), now), stampWords(new Date(2026, 11, 14, 9), now), stampWords(new Date(2026, 11, 1), now)], ['09:00', 'Mon', '1 Dec']);
});

test('late income asks whether it came in, with Record it filled in', () => {
  const d = notificationDrafts({ ...base, lateIncome: [{ key: 'takings@2026-12', name: 'Shop sales', due: at(14), amount: 45000, walletId: 'mtn', bucketId: 'shop', itemId: 'takings' }] });
  const n = d.find((x) => x.type === 'income_late')!;
  assert.equal(n.title, 'Shop sales came in?');
  assert.match(n.primaryAction!.route!, /^\/new\?type=income&basket=shop&item=takings&wallet=mtn&amount=45000$/);
});

test('an import message stays among the five until it expires, then goes', async () => {
  const { importFinishedDraft } = await import('../src/entities/Money/model/notifications');
  const { notificationId } = await import('../src/core/shared/notifications/types');
  const msg = importFinishedDraft('b1', 12, now);
  const id = notificationId(msg.groupKey);
  const stored = [{ ...msg, id, createdAt: now, updatedAt: now, readAt: null, resolvedAt: null, snoozedUntil: null, archivedAt: null }];
  // The rules never produce it, yet the next pass keeps it while in date.
  assert.deepEqual(notificationWrites(stored, [], [], now), []);
  const later = new Date(now.getTime() + 4 * 86_400_000);
  assert.deepEqual(notificationWrites(stored, [], [], later), [{ op: 'delete', id }]);
});
