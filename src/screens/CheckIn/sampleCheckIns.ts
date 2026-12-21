// The design's sample: Ama's account, made on 15 December 2026, her first
// check-in that day and the 3-month one (Login section 9).
import type { CheckIn } from '@/src/entities/CheckIn';

export const SAMPLE_CREATED = new Date(2026, 11, 15, 9, 12);

export const SAMPLE_START: CheckIn = { id: 'sample-start', kind: 'start', version: 'v1', dueAt: SAMPLE_CREATED, status: 'due', assignedBy: 'schedule' };

/** Since you started, as drawn: better on all four. */
export const SAMPLE_DONE_START: CheckIn = { ...SAMPLE_START, status: 'done', doneAt: SAMPLE_CREATED, answers: { q1: 1, q2: 1, q3: 3, q4: 1, q5: 2, q6: 1, q7: 3 } };
export const SAMPLE_MONTH3: CheckIn = { id: 'sample-month3', kind: 'month3', version: 'v1', dueAt: new Date(2027, 2, 15), status: 'done', doneAt: new Date(2027, 2, 16), assignedBy: 'schedule', answers: { q1: 4, q2: 3, q3: 2, q4: 2, q5: 3, q6: 2, q7: 2 } };
