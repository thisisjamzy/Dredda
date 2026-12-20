'use client';

import { useState } from 'react';
import type { PlanInterval } from '@/src/core/viewmodels/debt';
import {
  amount,
  AmountBox,
  amountOfEntry,

  dayKeyOf,
  firstPaymentAfter,
  HOW_OFTEN,
  moveDue,
  planPreview,
  planPreviewWords,
  planRepayment,
  savePlan,
  shortDay,
  unplanRepayment,
  useWalletWriter,
  type DebtDue,
  type DebtView,
  Actions,
  type Done,
} from '@/src/entities/Money';
import { DateField, Dialog, PressButton, Select } from '@/src/shared/ui';
import { Note, toDate, WalletField } from './fields';
import styles from './Debts.module.css';

type Props = {
  onClose: () => void;
  now: Date;
  debt: DebtView;
  wallets: { id: string; name: string; frozen: boolean }[];
  onDone: Done;
};

const tomorrow = (now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

/** Plan a repayment: one payment on a date, next to any regular plan. */
export function PlanRepaymentDialog({ onClose, now, debt: v, wallets, onDone }: Props) {
  const owed = v.side === 'owed';
  const [text, setText] = useState('');
  const [day, setDay] = useState('');
  const [walletId, setWalletId] = useState<string | null>(v.source.planWalletId ?? v.source.walletId);
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const n = amountOfEntry(text);
  const problem = n <= 0 ? 'Type the amount.' : !day ? 'Choose the date.' : toDate(day) < tomorrow(now) ? 'Choose a day after today.' : n > v.left + v.interestToCome + 0.5 && v.clearsOn ? `That is more than the ${amount(v.left)} left.` : null;

  const save = async () => {
    setTried(true);
    if (problem) return;
    const { ok, value } = await run((uid) => planRepayment(uid, v.id, { date: toDate(day), amount: n, walletId }));
    if (!ok) return;
    onDone(`${amount(n)} planned for ${shortDay(toDate(day))}`, value ?? undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={owed ? 'Plan money back' : 'Plan a repayment'} phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>
          {v.name}, {amount(v.left)} left
        </p>
        <AmountBox value={text} onChange={setText} />
        <div className={styles.pair}>
          <DateField label="Date" value={day} onChange={setDay} placeholder="Choose" />
          <WalletField label={owed ? 'Goes into' : 'Pay from'} value={walletId} onChange={setWalletId} wallets={wallets.filter((w) => !w.frozen)} none="Decide later" />
        </div>
        <Note>{owed ? 'It shows on this debt as money you expect. It is not counted until it comes in.' : 'It shows on this debt and as a bill on that day. Nothing is paid until you record it.'}</Note>
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          Plan it
        </Actions>
      </div>
    </Dialog>
  );
}

/** Payment plan: the regular payments, and what they come to. */
export function PaymentPlanDialog({ onClose, now, debt: v, wallets, onDone }: Props) {
  const p = v.source.plan?.isActive ? v.source.plan : null;
  const [text, setText] = useState(p ? String(p.amount) : '');
  const [often, setOften] = useState<PlanInterval>(p?.interval ?? 'monthly');
  const [first, setFirst] = useState(() => dayKeyOf(p?.nextOverride?.date ?? p?.nextPaymentDate ?? firstPaymentAfter(now)));
  const [walletId, setWalletId] = useState<string | null>(v.source.planWalletId ?? v.source.walletId);
  const [dated, setDated] = useState(() => v.source.scheduled.filter((s) => !s.recorded).sort((a, b) => a.date.getTime() - b.date.getTime()));
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const n = amountOfEntry(text);
  const plan = n > 0 ? { amount: n, interval: often, nextPaymentDate: toDate(first), isActive: true, nextOverride: null } : null;
  const preview = plan || dated.length ? planPreview(v.state, plan, dated) : null;
  const removed = v.source.scheduled.filter((s) => !s.recorded && !dated.some((d) => d.id === s.id));
  const problem = !plan && !p && !removed.length ? 'Type the amount of each payment.' : null;

  const save = async (stop = false) => {
    setTried(true);
    if (problem && !stop) return;
    const { ok } = await run(async (uid) => {
      for (const s of removed) await unplanRepayment(uid, v.id, s.id);
      await savePlan(uid, v.id, plan && !stop ? { amount: plan.amount, interval: plan.interval, first: plan.nextPaymentDate, walletId } : null);
    });
    if (!ok) return;
    onDone(stop || !plan ? 'Regular payments stopped' : 'Payment plan saved');
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Payment plan" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>
          {v.name}, {amount(v.left)} left
        </p>
        <AmountBox value={text} onChange={setText} note="Each payment" />
        <div className={styles.pair}>
          <Select showLabel label="How often" value={often} options={HOW_OFTEN} onChange={setOften} />
          <DateField label={p ? 'Next on' : 'Starting'} value={first} onChange={setFirst} align="end" />
        </div>
        <WalletField label={v.side === 'owed' ? 'Goes into' : 'Pay from'} value={walletId} onChange={setWalletId} wallets={wallets.filter((w) => !w.frozen)} none="Decide later" />
        {dated.length > 0 && (
          <div>
            <p className={styles.label}>Planned for a date</p>
            <ul className={styles.planned}>
              {dated.map((s) => (
                <li key={s.id}>
                  <span>
                    {shortDay(s.date)}, {s.amountMode === 'everything' ? 'all that is left' : amount(s.amount ?? 0)}
                  </span>
                  <PressButton className={styles.link} aria-label={`Remove the payment on ${shortDay(s.date)}`} onClick={() => setDated((d) => d.filter((x) => x.id !== s.id))}>
                    Remove
                  </PressButton>
                </li>
              ))}
            </ul>
          </div>
        )}
        {preview && <Note>{planPreviewWords(preview, Boolean(v.source.terms))}</Note>}
        <Actions onCancel={onClose} onSave={() => void save()} busy={busy} error={tried && problem ? problem : error}>
          Save plan
        </Actions>
        {p && (
          <PressButton className={styles.link} disabled={busy} onClick={() => void save(true)}>
            Stop the regular payments
          </PressButton>
        )}
      </div>
    </Dialog>
  );
}

/** Move a payment to a new date; the ones after it keep theirs. */
export function MoveDueDialog({ onClose, now, debt: v, due, onDone }: Omit<Props, 'wallets'> & { due: DebtDue }) {
  const [day, setDay] = useState('');
  const { run, busy, error } = useWalletWriter();
  const [tried, setTried] = useState(false);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const problem = !day ? 'Choose the new date.' : toDate(day) < today ? 'Choose today or a later day.' : null;
  const save = async () => {
    setTried(true);
    if (problem) return;
    const { ok } = await run((uid) => moveDue(uid, v.id, due, toDate(day)));
    if (!ok) return;
    onDone(`Moved to ${shortDay(toDate(day))}`);
    onClose();
  };
  return (
    <Dialog open onClose={onClose} title="Move this payment" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>
          {amount(due.amount)} for {v.name}, {due.overdue ? 'due since' : 'due'} {shortDay(due.date)}
        </p>
        <DateField label="New date" value={day} onChange={setDay} />
        <Note>Only this payment moves. The ones after it keep their dates.</Note>
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          Move it
        </Actions>
      </div>
    </Dialog>
  );
}
