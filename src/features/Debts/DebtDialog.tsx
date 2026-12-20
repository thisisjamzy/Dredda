'use client';

import { useState } from 'react';
import type { Compounding, InterestTerms, RatePeriod } from '@/src/core/viewmodels/debtInterest';
import type { PlanInterval } from '@/src/core/viewmodels/debt';
import {
  addDebt,
  AmountBox,
  amountOfEntry,

  dayKeyOf,
  editDebt,
  fcfa,
  firstPaymentAfter,
  HOW_OFTEN,
  loanName,
  newDebtState,
  planPreview,
  planPreviewWords,
  replayedState,
  useWalletWriter,
  type DebtDraft,
  type DebtSide,
  type DebtSource,
  Actions,
  type Done,
} from '@/src/entities/Money';
import { DateField, Dialog, PressButton, Segmented, Select, TextField } from '@/src/shared/ui';
import { AmountField, toDate, Note, Optional, WalletField } from './fields';
import styles from './Debts.module.css';

type Wallets = { id: string; name: string; balance: number; frozen: boolean }[];

type Props = {
  onClose: () => void;
  now: Date;
  wallets: Wallets;
  /** Changing this one; absent for a new debt. */
  debt?: DebtSource;
  onDone: Done;
  onDelete?: () => void;
  /** A new debt that has not arrived yet. */
  onExpected?: () => void;
};

const PER: { value: RatePeriod; label: string }[] = [
  { value: 'year', label: 'Year' },
  { value: 'month', label: 'Month' },
  { value: 'week', label: 'Week' },
  { value: 'day', label: 'Day' },
];
const COMPOUNDS: { value: Compounding; label: string; note: string }[] = [
  { value: 'monthly', label: 'Every month', note: 'Interest is added to what is left once a month' },
  { value: 'weekly', label: 'Every week', note: 'Interest is added to what is left once a week' },
  { value: 'daily', label: 'Every day', note: 'Interest is added to what is left each day' },
  { value: 'yearly', label: 'Every year', note: 'Interest is added to what is left once a year' },
];

/** New debt and Edit debt: what was borrowed or lent, its interest and its payment plan. */
export function DebtDialog({ onClose, now, wallets, debt, onDone, onDelete, onExpected }: Props) {
  const [side, setSide] = useState<DebtSide>(debt?.side ?? 'owe');
  const [text, setText] = useState(debt ? String(debt.principal) : '');
  const [name, setName] = useState(debt?.name ?? '');
  const [lender, setLender] = useState(debt?.lender ?? '');
  const [day, setDay] = useState(dayKeyOf(debt?.startDate ?? now));
  const [walletId, setWalletId] = useState<string | null>(debt ? debt.walletId : null);
  const [by, setBy] = useState(() => {
    const one = debt?.scheduled.find((s) => s.amountMode === 'everything' && !s.recorded);
    return one ? dayKeyOf(one.date) : '';
  });
  const [notes, setNotes] = useState(debt?.notes ?? '');
  const t = debt?.terms ?? null;
  const [withInterest, setWithInterest] = useState(Boolean(t));
  const [rate, setRate] = useState(t ? String(t.rate) : '');
  const [per, setPer] = useState<RatePeriod>(t?.ratePeriod ?? 'year');
  const [method, setMethod] = useState<'simple' | 'compound'>(t?.method ?? 'simple');
  const [compounding, setCompounding] = useState<Compounding>(t?.compounding ?? 'monthly');
  const p = debt?.plan?.isActive ? debt.plan : null;
  const [withPlan, setWithPlan] = useState(Boolean(p));
  const [each, setEach] = useState(p ? String(p.amount) : '');
  const [often, setOften] = useState<PlanInterval>(p?.interval ?? 'monthly');
  const [first, setFirst] = useState(() => dayKeyOf(p?.nextPaymentDate ?? firstPaymentAfter(now)));
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();

  const lent = side === 'owed';
  const n = amountOfEntry(text);
  const start = toDate(day);
  const rateNumber = Number(rate.replace(',', '.'));
  const terms: InterestTerms | null = withInterest && rateNumber > 0 ? { rate: rateNumber, ratePeriod: per, method, compounding: method === 'compound' ? compounding : null, startDate: start } : null;
  const locked = Boolean(debt?.repayments.length);
  const eachNumber = amountOfEntry(each);
  const plan = withPlan && eachNumber > 0 ? { amount: eachNumber, interval: often, nextPaymentDate: toDate(first), isActive: true, nextOverride: null } : null;
  const everything = by ? [{ id: 'by', date: toDate(by), amountMode: 'everything' as const, amount: null, recorded: false }] : [];
  const others = (debt?.scheduled ?? []).filter((s) => !s.recorded && s.amountMode === 'set');
  const state = debt?.repayments.length ? replayedState({ ...debt, startDate: start, terms }, now) : newDebtState(n, start, terms, now);
  const preview = n > 0 && (plan || everything.length) ? planPreview(state, plan, [...others, ...everything]) : null;
  const wallet = wallets.find((w) => w.id === walletId);
  // Lending takes money out, so the wallet must hold it. An unchanged debt already took it.
  const extra = debt && debt.walletId === walletId ? n - debt.principal : n;

  const problem =
    n <= 0
      ? 'Type the amount.'
      : !name.trim() && !lender.trim()
        ? `Give it a name, or say who ${lent ? 'you lent it to' : 'lent it'}.`
        : start > now
          ? 'The date is still to come.'
          : lent && wallet && extra > wallet.balance + 0.5
            ? `${wallet.name} has only ${fcfa(wallet.balance)}.`
            : withInterest && !(rateNumber > 0)
              ? 'Type the interest rate, or turn interest off.'
              : by && toDate(by) < start
                ? `"${lent ? 'Back by' : 'Repay by'}" is before the date it ${lent ? 'was lent' : 'was borrowed'}.`
                : withPlan && !plan
                  ? 'Type the amount of each payment, or turn the plan off.'
                  : null;

  const save = async () => {
    setTried(true);
    if (problem) return;
    const draft: DebtDraft = {
      side,
      amount: n,
      name,
      lender,
      date: start,
      walletId,
      repayBy: by ? toDate(by) : null,
      notes,
      interest: terms ? { rate: terms.rate, ratePeriod: terms.ratePeriod, method: terms.method, compounding: terms.compounding } : null,
      plan: plan ? { amount: plan.amount, interval: plan.interval, first: plan.nextPaymentDate, walletId: debt?.planWalletId ?? walletId } : null,
    };
    const { ok } = await run<unknown>((uid, ctx) => (debt ? editDebt(uid, debt.id, draft, ctx) : addDebt(uid, draft, ctx)));
    if (!ok) return;
    onDone(debt ? 'Changes saved' : `${loanName(name, lender, side)} added`);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={debt ? 'Edit debt' : 'New debt'} phone="page">
      <div className={styles.body}>
        {!debt && (
          <Segmented
            label="What happened"
            value={side}
            onChange={setSide}
            options={[
              { value: 'owe', label: 'I borrowed' },
              { value: 'owed', label: 'I lent' },
            ]}
          />
        )}
        {locked ? (
          <p className={styles.info}>
            <span>
              {lent ? 'Amount lent' : 'Amount borrowed'}: <span className={styles.strong}>{fcfa(n)}</span>
              <br />
              <span className={styles.note}>Locked after the first repayment</span>
            </span>
          </p>
        ) : (
          <AmountBox value={text} onChange={setText} />
        )}
        <div className={styles.pair}>
          <TextField label="Name" value={name} autoComplete="off" placeholder={lent ? 'Loan to Emmanuel' : 'Rent advance'} onChange={(e) => setName(e.target.value)} />
          <TextField label={lent ? 'Lent to' : 'Lent by'} value={lender} autoComplete="off" placeholder="Their name" onChange={(e) => setLender(e.target.value)} />
          <DateField label="Date" value={day} onChange={setDay} />
          <WalletField label={lent ? 'Came from' : 'Went into'} value={walletId} onChange={setWalletId} wallets={wallets.filter((w) => !w.frozen || w.id === walletId)} none="No wallet" />
          <DateField label={lent ? 'Back by' : 'Repay by'} value={by} onChange={setBy} placeholder="Optional" clearable />
          <TextField label="Notes" value={notes} autoComplete="off" placeholder="Optional" onChange={(e) => setNotes(e.target.value)} />
        </div>
        {!walletId && <p className={styles.note}>{lent ? 'No wallet: something sold on credit, or money lent before you started here. Your balances do not change.' : 'No wallet: something bought on credit, or money borrowed before you started here. Your balances do not change.'}</p>}

        <Optional
          title="Interest"
          note={withInterest ? `Dredda splits each repayment into interest and the amount ${lent ? 'lent' : 'borrowed'}` : `Add a rate if ${lent ? 'they pay' : 'you pay'} extra on top of what ${lent ? 'they' : 'you'} borrowed`}
          on={withInterest}
          onChange={setWithInterest}
        >
          <div className={styles.pair}>
            <TextField label="Rate" inputMode="decimal" autoComplete="off" placeholder="0" suffix="%" value={rate} onChange={(e) => setRate(e.target.value.replace(/[^\d.,]/g, ''))} />
            <Select showLabel label="Per" value={per} options={PER} onChange={setPer} />
          </div>
          <Segmented
            label="How it grows"
            value={method}
            onChange={setMethod}
            options={[
              { value: 'simple', label: 'Simple' },
              { value: 'compound', label: 'Compound' },
            ]}
          />
          {method === 'compound' ? (
            <div>
              <Select showLabel label="Compounds" value={compounding} options={COMPOUNDS} onChange={setCompounding} />
              <p className={styles.note}>{COMPOUNDS.find((c) => c.value === compounding)!.note}</p>
            </div>
          ) : (
            <p className={styles.note}>Interest is worked out on the amount still {lent ? 'owed' : 'borrowed'}, never on interest</p>
          )}
        </Optional>

        <Optional title="Payment plan" note="Split it into regular payments" on={withPlan} onChange={setWithPlan}>
          <div className={styles.pair}>
            <AmountField label="Each payment" value={each} onChange={setEach} />
            <Select
              showLabel
              label="How often"
              value={often}
              options={HOW_OFTEN}
              onChange={(v) => {
                setOften(v);
                if (!p) setFirst(dayKeyOf(firstPaymentAfter(now, v)));
              }}
            />
          </div>
          <DateField label={p ? 'Next payment' : 'First payment'} value={first} onChange={setFirst} />
        </Optional>
        {preview && <Note>{planPreviewWords(preview, Boolean(terms))}</Note>}

        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          {debt ? 'Save changes' : 'Save debt'}
        </Actions>
        {debt && onDelete && (
          <PressButton className={styles.link} onClick={onDelete}>
            Delete debt
          </PressButton>
        )}
        {!debt && side === 'owe' && onExpected && (
          <PressButton className={styles.link} onClick={onExpected}>
            Not here yet? Add a loan you expect
          </PressButton>
        )}
      </div>
    </Dialog>
  );
}
