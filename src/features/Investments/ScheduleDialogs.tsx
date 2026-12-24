'use client';

// Payments over time (design: Investments, section 6): the schedule money
// goes in on, what happened before Dredda, and the stretches that were
// missed. Regular payments and Mark a gap.

import { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  Actions,
  addPeriod,
  amount,
  AmountField,
  dayKeyOf,
  daysOf,
  EVERY_OPTIONS,
  formStyles as styles,
  periodTally,
  saveSchedule,
  shortDayKey,
  Sums,
  toDate,
  useWalletWriter,
  WalletField,
  type Done,
  type InvestmentSource,
  type PaymentPeriod,
  type PutPlan,
  type ScheduleEvery,
  type Side,
} from '@/src/entities/Money';
import { DateField, Dialog, IconButton, PressButton, RangeCalendar, Segmented, Select, TextField } from '@/src/shared/ui';
import own from './Schedule.module.css';

type Wallets = { id: string; name: string; balance: number; frozen: boolean }[];

const BEFORE_ID = 'before-dredda-put';
const EVERY: { value: ScheduleEvery; label: string }[] = EVERY_OPTIONS.filter((o): o is { value: ScheduleEvery; label: string } => o.value !== 'year');
const dayBefore = (key: string) => {
  const d = toDate(key);
  return dayKeyOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1));
};
const count = (n: number) => `${n} ${n === 1 ? 'payment' : 'payments'}`;

type Change = { id: string; from: string; text: string };

/** Regular payments: how much goes in, how often and from when; what happened before Dredda; and a summary of every day so far. */
export function RegularPaymentsDialog({ onClose, now, investment: s, wallets, onDone }: { onClose: () => void; now: Date; investment: InvestmentSource; wallets: Wallets; onDone: Done }) {
  const today = dayKeyOf(now);
  const plan = s.putPlan ?? null;
  const sorted = [...(plan?.amounts ?? [])].sort((a, b) => a.from.localeCompare(b.from));
  const [every, setEvery] = useState<ScheduleEvery>(plan?.every ?? 'day');
  const [first, setFirst] = useState(plan ? dayKeyOf(plan.first) : dayKeyOf(s.startDate));
  const [text, setText] = useState(sorted[0] ? String(Math.round(sorted[0].amount)) : '');
  const [changes, setChanges] = useState<Change[]>(sorted.slice(1).map((a, i) => ({ id: `c${i}`, from: a.from, text: String(Math.round(a.amount)) })));
  const [walletId, setWalletId] = useState<string | null>(plan?.walletId ?? null);
  const oldBefore = (s.periods ?? []).find((p) => p.id === BEFORE_ID) ?? null;
  const firstEntry = s.entries.filter((e) => e.part === 'put_in').sort((a, b) => a.date.getTime() - b.date.getTime())[0]?.date ?? null;
  const [beforeOn, setBeforeOn] = useState(Boolean(oldBefore));
  const [beforeTo, setBeforeTo] = useState(oldBefore?.to ?? (firstEntry ? dayBefore(dayKeyOf(firstEntry)) : dayBefore(today)));
  const [tried, setTried] = useState(false);
  const [stopping, setStopping] = useState(false);
  const { run, busy, error } = useWalletWriter();

  const n = Number(text) || 0;
  const draft: PutPlan | null = n > 0 && first ? { amounts: [{ from: first, amount: n }, ...changes.filter((c) => c.from && Number(c.text) > 0).map((c) => ({ from: c.from, amount: Number(c.text) }))], every, first: toDate(first), walletId } : null;
  const periods: PaymentPeriod[] = [...(s.periods ?? []).filter((p) => p.id !== BEFORE_ID), ...(beforeOn && beforeTo >= first ? [{ id: BEFORE_ID, kind: 'before_dredda' as const, from: first, to: beforeTo, note: '', side: 'put' as const }] : [])];
  const p = draft ? daysOf({ ...s, putPlan: draft, periods }, 'put', now) : null;
  const beforeTally = p && beforeOn ? periodTally(p, first, beforeTo) : null;

  const problem =
    n <= 0
      ? 'Type the usual amount.'
      : !first
        ? 'Choose the day of the first payment.'
        : first > today
          ? 'The first payment is still to come. Choose a day up to today.'
          : changes.some((c) => !c.from || !(Number(c.text) > 0))
            ? 'Give each change a day and an amount, or remove it.'
            : changes.some((c) => c.from <= first)
              ? 'A change of amount starts after the first payment.'
              : new Set(changes.map((c) => c.from)).size < changes.length
                ? 'Two changes start on the same day.'
                : beforeOn && (beforeTo < first || beforeTo > today)
                  ? 'Paid before Dredda ends between the first payment and today.'
                  : null;

  const save = async () => {
    setTried(true);
    if (problem || !draft) return;
    const { ok } = await run((uid, ctx) => saveSchedule(uid, s.id, draft, periods, ctx, s.currency ?? ctx.display));
    if (!ok) return;
    onDone(`Regular payments into ${s.name} saved`);
    onClose();
  };
  const stop = async () => {
    const { ok } = await run((uid, ctx) => saveSchedule(uid, s.id, null, (s.periods ?? []).filter((x) => x.side !== 'put'), ctx, s.currency ?? ctx.display));
    if (!ok) return;
    onDone(`${s.name} no longer has regular payments`);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Regular payments" phone="page" wide>
      <div className={own.columns}>
        <div className={styles.body}>
          <p className={styles.lead}>{s.name}: money you put in on a schedule</p>
          <div className={styles.pair}>
            <AmountField label="Amount each time" value={text} onChange={setText} />
            <Select showLabel label="Every" value={every} options={EVERY} onChange={setEvery} />
          </div>
          {changes.map((c) => (
            <div key={c.id} className={own.change}>
              <DateField label="New amount from" value={c.from} onChange={(from) => setChanges((list) => list.map((x) => (x.id === c.id ? { ...x, from } : x)))} />
              <AmountField label="Amount" value={c.text} onChange={(t) => setChanges((list) => list.map((x) => (x.id === c.id ? { ...x, text: t } : x)))} />
              <IconButton icon={X} label="Remove this change" size="md" onClick={() => setChanges((list) => list.filter((x) => x.id !== c.id))} className={own.remove} />
            </div>
          ))}
          <PressButton className={`${styles.link} ${own.add}`} onClick={() => setChanges((list) => [...list, { id: crypto.randomUUID(), from: today, text: text }])}>
            <Plus size={16} aria-hidden /> Change the amount from a date
          </PressButton>
          <div className={styles.pair}>
            <DateField label="First payment on" value={first} onChange={setFirst} />
            <WalletField label="Paid from" value={walletId} onChange={setWalletId} wallets={wallets.filter((w) => !w.frozen)} none="Any wallet" />
          </div>

          <div className={own.block}>
            <p className={styles.label}>Before Dredda</p>
            <p className={styles.note}>{firstEntry ? `Your first payment recorded in Dredda is ${shortDayKey(dayKeyOf(firstEntry))} ${firstEntry.getFullYear()}.` : 'Nothing is recorded in Dredda for it yet.'} Were the payments before that made?</p>
            <Segmented
              label="Paid before Dredda"
              quiet
              value={beforeOn ? 'yes' : 'no'}
              options={[
                { value: 'no', label: 'Not saying' },
                { value: 'yes', label: 'Paid before Dredda' },
              ]}
              onChange={(v) => setBeforeOn(v === 'yes')}
            />
            {beforeOn && (
              <>
                <div className={styles.pair}>
                  <DateField label="From" value={first} onChange={setFirst} />
                  <DateField label="To" value={beforeTo} onChange={setBeforeTo} />
                </div>
                <p className={styles.note}>
                  {beforeTally ? `${count(beforeTally.count)}, ${amount(beforeTally.amount)}. ` : ''}They count as paid. Your wallets stay as they are. Mark any weeks that were skipped on the page, with Mark a gap.
                </p>
              </>
            )}
          </div>
          <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
            Save payments
          </Actions>
          {plan && (
            <PressButton className={own.stop} disabled={busy} onClick={() => (stopping ? void stop() : setStopping(true))}>
              {stopping ? 'Press again to stop regular payments' : 'Stop regular payments'}
            </PressButton>
          )}
        </div>
        {p && (
          <aside className={own.summary} aria-label="What it adds up to">
            <p className={styles.label}>From {shortDayKey(first)} to today</p>
            <Sums
              lines={[
                [`Due, ${count(p.due.count)}`, p.due.amount],
                [`Paid, ${count(p.paid.count)}`, p.paid.amount],
                [`Missed, ${count(p.missed.count)}`, p.missed.amount],
                ...(p.today ? ([[`Due today`, p.today.amount]] as [string, number][]) : []),
              ]}
            />
            <Timeline p={p} />
            <p className={styles.note}>{p.open.count === 0 ? 'Every day is accounted for.' : `${p.open.count === 1 ? '1 day is' : `${p.open.count} days are`} not accounted for yet. Mark them as missed or paid before Dredda on the page.`}</p>
          </aside>
        )}
      </div>
    </Dialog>
  );
}

/** A strip from the first payment to today, coloured by what happened. */
export function Timeline({ p }: { p: NonNullable<ReturnType<typeof daysOf>> }) {
  const runs: { state: string; n: number }[] = [];
  for (const d of p.days) {
    const st = d.state === 'late' || d.state === 'ahead' ? 'paid' : d.state;
    if (runs.at(-1)?.state === st) runs.at(-1)!.n += 1;
    else runs.push({ state: st, n: 1 });
  }
  return (
    <div className={own.timeline} aria-hidden>
      {runs.map((r, i) => (
        <span key={i} className={own[`t_${r.state}`]} style={{ flexGrow: r.n }} />
      ))}
    </div>
  );
}

/** Mark a gap: a stretch on a real calendar, missed or paid before Dredda. */
export function MarkGapDialog({ onClose, now, investment: s, side, onDone }: { onClose: () => void; now: Date; investment: InvestmentSource; side: Side; onDone: Done }) {
  const [kind, setKind] = useState<PaymentPeriod['kind']>('missed');
  const [from, setFrom] = useState<Date | null>(null);
  const [to, setTo] = useState<Date | null>(null);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const p = useMemo(() => daysOf(s, side, now), [s, side, now]);
  const a = from ? dayKeyOf(from) : '';
  const b = to ? dayKeyOf(to) : a;
  const t = p && a ? periodTally(p, a, b) : null;
  const problem = !a ? 'Choose the first and last day on the calendar.' : !t || t.count === 0 ? 'No payment was due in those days.' : null;

  const save = async () => {
    setTried(true);
    if (problem) return;
    const period: PaymentPeriod = { id: crypto.randomUUID(), kind, from: a, to: b, note: note.trim(), side };
    const { ok, value } = await run((uid) => addPeriod(uid, s.id, period));
    if (!ok) return;
    onDone(`${count(t!.count)} marked as ${kind === 'missed' ? 'missed' : 'paid before Dredda'}`, value ?? undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Mark a gap" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>{s.name}: days when {kind === 'missed' ? 'no payment was made' : 'payments were made before Dredda'}</p>
        <Segmented
          label="What happened"
          quiet
          value={kind}
          options={[
            { value: 'missed', label: 'Missed' },
            { value: 'before_dredda', label: 'Paid before Dredda' },
          ]}
          onChange={setKind}
        />
        <RangeCalendar
          from={from}
          to={to}
          max={now}
          onPick={(f, t2) => {
            setFrom(f);
            setTo(t2);
          }}
        />
        <p className={styles.note}>{a ? `${shortDayKey(a)}${b !== a ? ` to ${shortDayKey(b)}` : ''}: ${t ? `${count(t.count)}, ${amount(t.amount)}` : ''}` : 'Tap the first day, then the last.'}</p>
        <TextField label="Note" value={note} autoComplete="off" placeholder="Optional, such as Stall closed for repairs" onChange={(e) => setNote(e.target.value)} />
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          {t && t.count > 0 ? `Mark ${t.count} ${t.count === 1 ? 'day' : 'days'}` : 'Mark the days'}
        </Actions>
      </div>
    </Dialog>
  );
}
