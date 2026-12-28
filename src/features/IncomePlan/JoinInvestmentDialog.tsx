'use client';

// Join an income into an investment that already exists (James, 28 December
// 2026: Blvrd and Blvrd 1 were the same money, expected twice). The income's
// payments become the investment's returns, what it pays for moves to the
// investment, and the income goes.

import { useMemo, useState } from 'react';
import { monthKeyOf, type ItemMonth } from '@/src/core/shared/budget/monthBudget';
import { Actions, amount, expectedDays, formStyles, joinIncomeIntoInvestment, matchReturns, shortDay, useWalletWriter, type Done, type IncomeReceipt, type InvestmentSource } from '@/src/entities/Money';
import { Dialog, Select } from '@/src/shared/ui';

type Props = {
  onClose: () => void;
  now: Date;
  income: { id: string; bucketId: string | null; name: string };
  receipts: IncomeReceipt[];
  investments: InvestmentSource[];
  /** What the income pays for, planned this month and later. */
  plan: ItemMonth[];
  onDone: Done;
  onJoined: (investmentId: string) => void;
};

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function JoinInvestmentDialog({ onClose, now, income, receipts, investments, plan, onDone, onJoined }: Props) {
  const open = investments.filter((i) => !i.closed);
  const [chosen, setChosen] = useState(open.length === 1 ? open[0].id : '');
  const { run, busy, error } = useWalletWriter();
  const inv = open.find((i) => i.id === chosen) ?? null;
  const total = receipts.reduce((s, r) => s + r.amount, 0);

  // Each payment on the investment's due day it answers, leaving out days its own returns already answer.
  const matched = useMemo(() => {
    if (!inv?.plan) return null;
    const taken = new Set(inv.entries.filter((e) => e.part === 'return' && e.due).map((e) => e.due!));
    const days = expectedDays(inv.plan.first, inv.plan.every, now).filter((d) => !taken.has(d.key));
    return matchReturns(days, receipts, inv.plan.every, inv.plan.mode === 'fixed' ? inv.plan.value : 0);
  }, [inv, receipts, now]);
  // Payments on the same day and for the same amount as a return the investment already has: likely the same money twice.
  const twins = useMemo(() => (inv ? receipts.filter((r) => inv.entries.some((e) => e.part === 'return' && e.date.toDateString() === r.date.toDateString() && Math.abs(e.amount - r.amount) < 0.5)) : []), [inv, receipts]);

  const save = async () => {
    if (!inv) return;
    const { ok } = await run((uid, ctx) => joinIncomeIntoInvestment(uid, { id: income.id, bucketId: income.bucketId }, inv.id, { answers: matched?.answers ?? new Map(), from: monthKeyOf(now), plan }, ctx));
    if (!ok) return;
    onDone(`${income.name} joined into ${inv.name}`);
    onClose();
    onJoined(inv.id);
  };

  return (
    <Dialog open onClose={onClose} title="Join into an investment" phone="page">
      <div className={formStyles.body}>
        <p className={formStyles.lead}>For an income that is really the returns of an investment you already have, so the money is not expected twice.</p>
        <Select
          label="Which investment?"
          showLabel
          value={chosen}
          options={[{ value: '', label: open.length ? 'Choose an investment' : 'You have no open investment' }, ...open.map((i) => ({ value: i.id, label: i.name }))]}
          onChange={setChosen}
        />
        {inv && (
          <>
            <ul className={formStyles.lead}>
              <li>
                {receipts.length
                  ? `${count(receipts.length, 'payment', 'payments')} that came in (${amount(total)}) become returns of ${inv.name}${matched ? `, each on the due day it was for (${count(matched.answers.size, 'day', 'days')} matched)` : ''}.`
                  : `Nothing came in from ${income.name}, so no payment moves.`}
              </li>
              {plan.length > 0 && <li>{`What it pays for (${plan.map((p) => p.name).join(', ')}) is paid by ${inv.name} from this month on.`}</li>}
              <li>{`${income.name} is then deleted, so the money is expected only once.`}</li>
            </ul>
            {twins.length > 0 && (
              <p className={formStyles.info}>
                {count(twins.length, 'payment looks', 'payments look')} like {twins.length === 1 ? 'a return' : 'returns'} {inv.name} already has ({twins.map((t) => shortDay(t.date)).join(', ')}). If the same money was recorded twice, delete the extra entry after joining.
              </p>
            )}
            <p className={formStyles.lead}>This cannot be undone.</p>
          </>
        )}
        <Actions onCancel={onClose} onSave={save} busy={busy} error={error} disabled={!inv}>
          Join them
        </Actions>
      </div>
    </Dialog>
  );
}
