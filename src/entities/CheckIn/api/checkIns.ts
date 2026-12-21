'use client';

// Money check-ins in Firestore: users/{uid}/checkins/{id} (build brief D2).

import { addDoc, getDocs, serverTimestamp, Timestamp, updateDoc } from 'firebase/firestore';
import { checkInRef, checkInsRef } from '@/src/core/shared/firestore/refs';
import { firstCheckIn, nextCheckIn, snoozeUntil, type CheckIn } from '../model/checkIn';

type Stamp = { toDate(): Date } | null | undefined;
const dateOf = (v: Stamp) => (v && typeof v.toDate === 'function' ? v.toDate() : null);

export async function readCheckIns(uid: string): Promise<CheckIn[]> {
  const snap = await getDocs(checkInsRef(uid));
  return snap.docs.map((d) => {
    const x = d.data();
    return {
      id: d.id,
      kind: x.kind,
      version: x.version,
      dueAt: dateOf(x.dueAt) ?? new Date(0),
      status: x.status,
      answers: x.answers,
      doneAt: dateOf(x.doneAt),
      snoozedUntil: dateOf(x.snoozedUntil),
      assignedBy: x.assignedBy,
    } as CheckIn;
  });
}

const toDoc = (c: Omit<CheckIn, 'id'>) => ({ kind: c.kind, version: c.version, dueAt: Timestamp.fromDate(c.dueAt), status: c.status, assignedBy: c.assignedBy ?? 'schedule' });

/** At first start: the 'start' one, unless the account has one already. */
export async function ensureFirstCheckIn(uid: string, now: Date): Promise<CheckIn> {
  const all = await readCheckIns(uid);
  const start = all.find((c) => c.kind === 'start');
  if (start) return start;
  const fresh = firstCheckIn(now);
  const ref = await addDoc(checkInsRef(uid), toDoc(fresh));
  return { ...fresh, id: ref.id };
}

/** Done or skipped, then the next scheduled one is made. Returns it. */
export async function finishCheckIn(uid: string, c: CheckIn, createdAt: Date, outcome: { status: 'done'; answers: Record<string, number | string> } | { status: 'skipped' }): Promise<Omit<CheckIn, 'id'> | null> {
  await updateDoc(checkInRef(uid, c.id), outcome.status === 'done' ? { status: 'done', answers: outcome.answers, doneAt: serverTimestamp() } : { status: 'skipped' });
  const next = nextCheckIn(createdAt, c);
  if (!next) return null;
  const all = await readCheckIns(uid);
  if (!all.some((x) => x.status === 'due' && x.kind === next.kind && x.assignedBy !== 'team')) await addDoc(checkInsRef(uid), toDoc(next));
  return next;
}

/** "Not now": three days later. */
export async function snoozeCheckIn(uid: string, c: CheckIn, now: Date): Promise<void> {
  await updateDoc(checkInRef(uid, c.id), { snoozedUntil: Timestamp.fromDate(snoozeUntil(now)) });
}
