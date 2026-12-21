// The money check-in (build brief D2): eight questions, about two minutes,
// at the start, after 3 months, after 6 months, then every 6 months. The
// team may also assign one (assignedBy 'team'); those show the same way.
// Pure, tested in test/checkInSchedule.test.ts.

export type CheckInKind = 'start' | 'month3' | 'month6' | 'later';
export type CheckInStatus = 'due' | 'done' | 'skipped';
export const CHECK_IN_VERSION = 'v1';

/** users/{uid}/checkins/{id} */
export interface CheckIn {
  id: string;
  kind: CheckInKind;
  version: string;
  dueAt: Date;
  status: CheckInStatus;
  answers?: Record<string, number | string>;
  doneAt?: Date | null;
  snoozedUntil?: Date | null;
  assignedBy?: 'schedule' | 'team';
}

export type Question =
  | { id: string; kind: 'scale'; text: string }
  | { id: string; kind: 'choice'; text: string; options: string[] }
  | { id: string; kind: 'written'; text: string; max: number };

/** Stored 0 to 4. */
export const SCALE = ['Strongly disagree', 'Disagree', 'Not sure', 'Agree', 'Strongly agree'];
export const WRITTEN_MAX = 300;

/** The eight questions of v1; the fourth names 50 000 FCFA in the display currency. */
export function questions(emergencyAmount = '50 000 FCFA'): Question[] {
  return [
    { id: 'q1', kind: 'scale', text: 'I know how much money I have across all my wallets.' },
    { id: 'q2', kind: 'scale', text: 'I plan what my money will do before the month starts.' },
    { id: 'q3', kind: 'choice', text: 'How often does money run out before the month ends?', options: ['Never', 'Rarely', 'Sometimes', 'Often', 'Every month'] },
    { id: 'q4', kind: 'scale', text: `I could handle an unexpected expense of ${emergencyAmount}.` },
    { id: 'q5', kind: 'scale', text: 'I feel in control of my money.' },
    { id: 'q6', kind: 'choice', text: 'How do you keep track of your spending today?', options: ['I do not', 'In my head', 'A notebook or phone notes', 'A spreadsheet', 'Another app'] },
    { id: 'q7', kind: 'scale', text: 'Thinking about money makes me anxious.' },
    { id: 'q8', kind: 'written', text: 'What would you most like to change about your money?', max: WRITTEN_MAX },
  ];
}

export const addMonths = (d: Date, n: number) => {
  const r = new Date(d);
  const day = r.getDate();
  r.setDate(1);
  r.setMonth(r.getMonth() + n);
  r.setDate(Math.min(day, new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate()));
  return r;
};
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());

/** The first one, made at first start and due straight away. */
export const firstCheckIn = (now: Date): Omit<CheckIn, 'id'> => ({ kind: 'start', version: CHECK_IN_VERSION, dueAt: now, status: 'due', assignedBy: 'schedule' });

/**
 * The scheduled one that follows a check-in once it is done or skipped:
 * account creation + 3 months, + 6 months, then 6 months after each.
 * One the team assigned does not move the schedule.
 */
export function nextCheckIn(createdAt: Date, after: Pick<CheckIn, 'kind' | 'dueAt' | 'assignedBy'>): Omit<CheckIn, 'id'> | null {
  if (after.assignedBy === 'team') return null;
  const base = { version: CHECK_IN_VERSION, status: 'due' as const, assignedBy: 'schedule' as const };
  if (after.kind === 'start') return { ...base, kind: 'month3', dueAt: addMonths(createdAt, 3) };
  if (after.kind === 'month3') return { ...base, kind: 'month6', dueAt: addMonths(createdAt, 6) };
  if (after.kind === 'month6') return { ...base, kind: 'later', dueAt: addMonths(createdAt, 12) };
  return { ...base, kind: 'later', dueAt: addMonths(after.dueAt, 6) };
}

/** Due now: not answered or skipped, its day has come, and not put off. */
export const isDueNow = (c: CheckIn, now: Date) => c.status === 'due' && c.dueAt <= now && (!c.snoozedUntil || c.snoozedUntil <= now);

/** The check-in to show, the earliest that is due now. */
export function dueCheckIn(all: CheckIn[], now: Date): CheckIn | null {
  return all.filter((c) => isDueNow(c, now)).sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())[0] ?? null;
}

/** "Not now" puts it off for three days. */
export const snoozeUntil = (now: Date) => addDays(now, 3);

/** "Your 3-month check-in" */
export function checkInTitle(c: Pick<CheckIn, 'kind' | 'assignedBy'>): string {
  if (c.kind === 'month3') return 'Your 3-month check-in';
  if (c.kind === 'month6') return 'Your 6-month check-in';
  if (c.kind === 'start') return 'Your first money check-in';
  return 'Your money check-in';
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const longDate = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

/** The thank-you line: when the next one comes. */
export function thanksLine(next: Pick<CheckIn, 'dueAt'> | null, now: Date): string {
  if (!next) return 'Your answers are saved.';
  const months = Math.max(1, Math.round((next.dueAt.getTime() - now.getTime()) / (30.44 * 24 * 3600 * 1000)));
  return `Your answers are saved. We will check in again in ${months} ${months === 1 ? 'month' : 'months'}, around ${longDate(next.dueAt)}, and show you what has changed.`;
}

/** Since you started: the statements compared, as designed. */
const SINCE: { id: string; text: string; lowerIsBetter?: boolean }[] = [
  { id: 'q1', text: 'I know how much money I have across all my wallets.' },
  { id: 'q2', text: 'I plan what my money will do before the month starts.' },
  { id: 'q3', text: 'Money runs out before the month ends.', lowerIsBetter: true },
  { id: 'q5', text: 'I feel in control of my money.' },
];

export interface SinceRow {
  id: string;
  text: string;
  /** 0 to 1, for the Then and Now bars. */
  then: number;
  now: number;
  better: boolean;
  /** "Disagree, now strongly agree" */
  words: string;
}

const wordOf = (id: string, v: number) => {
  const q = questions().find((x) => x.id === id);
  const list = q?.kind === 'choice' ? q.options : SCALE;
  return list[v] ?? '';
};

export function sinceYouStarted(start: CheckIn, later: CheckIn): SinceRow[] {
  return SINCE.flatMap((s) => {
    const a = start.answers?.[s.id];
    const b = later.answers?.[s.id];
    if (typeof a !== 'number' || typeof b !== 'number') return [];
    const then = wordOf(s.id, a);
    const now = wordOf(s.id, b);
    return [{ id: s.id, text: s.text, then: a / 4, now: b / 4, better: s.lowerIsBetter ? b < a : b > a, words: `${then}, now ${now.toLowerCase()}` }];
  });
}

/** Whether every question that needs an answer has one (the written one is optional). */
export function answered(qs: Question[], answers: Record<string, number | string>): boolean {
  return qs.every((q) => q.kind === 'written' || typeof answers[q.id] === 'number');
}
