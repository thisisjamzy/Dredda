// Reports of an investment's payments over time, to share with the group
// that runs it (design: Investments, section 6, PDF / Statement and PDF /
// Weekly report). Named after the investment, with the group and the member
// paying; Dredda shows only as the tracker, in the footer. The words are
// worked out here (pure, tested), and reportPdf.ts draws them.

// The model files, not the whole entity, so this stays testable.
import { dayKeyOf } from '@/src/entities/Money/model/basketForm';
import { amount } from '@/src/entities/Money/model/format';
import { daysOf, mondayOf, shortDayKey, STATE_WORDS, toDay, type Bucket, type Side } from '@/src/entities/Money/model/investmentDays';
import type { InvestmentSource } from '@/src/entities/Money/model/investments';

export type ReportKind = 'statement' | 'week';

export interface ReportRow {
  date: string;
  what: string;
  amount: string;
  /** A missed day is shown in black, a paid one in ink, one not paid yet muted. */
  tone: 'paid' | 'missed' | 'open';
}

export interface Report {
  kind: ReportKind;
  /** "Statement" or "Weekly report". */
  label: string;
  title: string;
  /** "Run by Akwa Market Women. Member: Ama" */
  byline: string;
  period: string;
  madeOn: string;
  figures: { label: string; value: string; note: string }[];
  /** Bars: by month for a statement, the last 6 weeks for a weekly report. */
  bars: { label: string; due: number; paid: number; before: number; missed: number }[];
  barsTitle: string;
  /** A statement's month by month table. */
  months: { label: string; due: string; paid: string; missed: string }[];
  gaps: { title: string; dates: string; note: string }[];
  rowsTitle: string;
  rows: ReportRow[];
  footer: string;
  fileName: string;
}

const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const count = (n: number) => `${n} ${n === 1 ? 'payment' : 'payments'}`;
const full = (key: string) => `${shortDayKey(key)} ${key.slice(0, 4)}`;

export function buildReport(s: InvestmentSource, side: Side, now: Date, o: { kind: ReportKind; from: string; to: string; member: string; unit: string }): Report | null {
  const p = daysOf(s, side, now);
  if (!p) return null;
  const week = o.kind === 'week';
  const monday = week ? dayKeyOf(mondayOf(toDay(o.from))) : o.from;
  const sunday = week ? dayKeyOf(new Date(toDay(monday).getTime() + 6.5 * 86_400_000)) : o.to;
  const from = week ? monday : o.from;
  const to = week ? sunday : o.to;
  const inRange = p.days.filter((d) => d.key >= from && d.key <= to);
  const sum = (list: typeof inRange) => list.reduce((t, d) => t + d.amount, 0);
  const paid = inRange.filter((d) => d.state === 'paid' || d.state === 'late' || d.state === 'ahead' || d.state === 'before');
  const missed = inRange.filter((d) => d.state === 'missed');
  const open = inRange.filter((d) => d.state === 'open' || d.state === 'today');

  const rows: ReportRow[] = inRange.map((d) => ({
    date: full(d.key),
    what: `${STATE_WORDS[d.state]}${d.paidOn ? `, on ${shortDayKey(dayKeyOf(d.paidOn))}` : ''}`,
    amount: d.state === 'missed' || d.state === 'open' || d.state === 'today' ? `0 of ${amount(d.amount)}` : amount(d.amount),
    tone: d.state === 'missed' ? 'missed' : d.state === 'open' || d.state === 'today' ? 'open' : 'paid',
  }));
  // Days of the week still to come, so the week reads Monday to Sunday.
  if (week) {
    const shown = new Set(inRange.map((d) => d.key));
    for (let i = 0; i < 7; i++) {
      const k = dayKeyOf(new Date(toDay(monday).getFullYear(), toDay(monday).getMonth(), toDay(monday).getDate() + i));
      if (k > dayKeyOf(now) && !shown.has(k)) rows.push({ date: full(k), what: 'Still to come', amount: '', tone: 'open' });
    }
  }

  const toBar = (b: Bucket) => ({ label: b.label, due: b.due, paid: b.before + b.inDredda, before: b.before, missed: b.missedCount });
  const months = p.months.filter((m) => m.key >= from.slice(0, 7) && m.key <= to.slice(0, 7));
  const weeks = p.weeks.filter((w) => w.key <= monday).slice(-6);
  const bySide = side === 'put' ? 'Paid' : 'Received';

  const label = week ? 'Weekly report' : 'Statement';
  const period = week ? `Week of ${full(monday)}` : `${full(from)} to ${full(to)}`;
  return {
    kind: o.kind,
    label,
    title: s.name,
    byline: [s.runBy ? `Run by ${s.runBy}` : '', o.member ? `Member: ${o.member}` : ''].filter(Boolean).join('. '),
    period,
    madeOn: `Made on ${full(dayKeyOf(now))}`,
    figures: [
      { label: 'Due', value: amount(sum(inRange)), note: count(inRange.length) },
      { label: bySide, value: amount(sum(paid)), note: count(paid.length) },
      { label: 'Missed', value: amount(sum(missed)), note: count(missed.length) },
      week ? { label: `${bySide} so far, in all`, value: amount(p.paid.amount), note: `Since ${full(dayKeyOf(p.schedule.first))}` } : { label: 'Not paid yet', value: amount(sum(open)), note: count(open.length) },
    ],
    bars: (week ? weeks : months).map(toBar),
    barsTitle: week ? 'The last 6 weeks' : `${bySide} each month`,
    months: week
      ? []
      : months.map((m) => ({ label: `${MONTHS_LONG[Number(m.key.slice(5)) - 1]} ${m.key.slice(0, 4)}`, due: amount(m.due), paid: amount(m.before + m.inDredda), missed: m.missedCount ? count(m.missedCount) : '' })),
    gaps: (s.periods ?? [])
      .filter((x) => x.side === side && x.to >= from && x.from <= to)
      .map((x) => ({ title: x.kind === 'missed' ? 'Missed' : 'Paid before Dredda', dates: x.from === x.to ? full(x.from) : `${full(x.from)} to ${full(x.to)}`, note: x.note })),
    rowsTitle: week ? 'Day by day' : 'Every payment',
    rows,
    footer: `All amounts are in ${o.unit}. Tracked with Dredda.`,
    fileName: `${s.name} ${week ? `week of ${monday}` : `statement ${from} to ${to}`}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .concat('.pdf'),
  };
}
