// Money check-ins (build brief D2): the schedule, what is due, and Since you started.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answered, checkInTitle, dueCheckIn, firstCheckIn, nextCheckIn, questions, sinceYouStarted, snoozeUntil, thanksLine, type CheckIn } from '../src/entities/CheckIn/model/checkIn';

const created = new Date(2026, 11, 15, 9, 12);
const day = (y: number, m: number, d: number) => new Date(y, m, d);

test('the schedule: start, 3 months, 6 months, then every 6 months', () => {
  const start = firstCheckIn(created);
  assert.equal(start.kind, 'start');
  const m3 = nextCheckIn(created, start)!;
  assert.deepEqual([m3.kind, m3.dueAt.toDateString()], ['month3', day(2027, 2, 15).toDateString()]);
  const m6 = nextCheckIn(created, m3)!;
  assert.deepEqual([m6.kind, m6.dueAt.toDateString()], ['month6', day(2027, 5, 15).toDateString()]);
  const l1 = nextCheckIn(created, m6)!;
  assert.deepEqual([l1.kind, l1.dueAt.toDateString()], ['later', day(2027, 11, 15).toDateString()]);
  const l2 = nextCheckIn(created, l1)!;
  assert.equal(l2.dueAt.toDateString(), day(2028, 5, 15).toDateString());
});

test('one the team assigned does not move the schedule', () => {
  assert.equal(nextCheckIn(created, { kind: 'later', dueAt: created, assignedBy: 'team' }), null);
});

test('what is due: its day has come and it was not put off', () => {
  const now = day(2027, 2, 20);
  const c = (over: Partial<CheckIn>): CheckIn => ({ id: 'x', kind: 'month3', version: 'v1', dueAt: day(2027, 2, 15), status: 'due', ...over });
  assert.equal(dueCheckIn([c({})], now)?.id, 'x');
  assert.equal(dueCheckIn([c({ status: 'done' })], now), null);
  assert.equal(dueCheckIn([c({ dueAt: day(2027, 3, 1) })], now), null);
  assert.equal(dueCheckIn([c({ snoozedUntil: snoozeUntil(now) })], now), null);
  assert.equal(dueCheckIn([c({ snoozedUntil: day(2027, 2, 19) })], now)?.id, 'x');
  assert.equal(snoozeUntil(now).toDateString(), day(2027, 2, 23).toDateString());
  assert.equal(checkInTitle({ kind: 'month3' }), 'Your 3-month check-in');
});

test('eight questions; the written one is optional', () => {
  const qs = questions('50 000 FCFA');
  assert.equal(qs.length, 8);
  assert.match(qs[3].text, /50 000 FCFA/);
  const all = { q1: 1, q2: 1, q3: 3, q4: 2, q5: 2, q6: 1, q7: 3 };
  assert.ok(answered(qs, all));
  assert.ok(!answered(qs, { ...all, q5: undefined as unknown as number }));
});

test('Since you started compares four answers; for running out, lower is better', () => {
  const start: CheckIn = { id: 's', kind: 'start', version: 'v1', dueAt: created, status: 'done', answers: { q1: 1, q2: 1, q3: 3, q5: 2 } };
  const later: CheckIn = { id: 'l', kind: 'month3', version: 'v1', dueAt: created, status: 'done', answers: { q1: 4, q2: 3, q3: 2, q5: 3 } };
  const rows = sinceYouStarted(start, later);
  assert.deepEqual(rows.map((r) => r.id), ['q1', 'q2', 'q3', 'q5']);
  assert.ok(rows.every((r) => r.better));
  assert.equal(rows[0].words, 'Disagree, now strongly agree');
  assert.equal(rows[2].words, 'Often, now sometimes');
  assert.equal(rows[3].words, 'Not sure, now agree');
  assert.match(thanksLine(nextCheckIn(created, firstCheckIn(created)), created), /in 3 months, around 15 March 2027/);
});
