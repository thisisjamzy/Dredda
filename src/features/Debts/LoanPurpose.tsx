'use client';

import { useMemo, useState } from 'react';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { debtFundingKey, loanBaskets, loanCoverLine, loanPurposeChanges, setLoanPurpose, useBudget, useWalletWriter, type DebtSource, type Done, type LoanBasket, Actions, formStyles as styles } from '@/src/entities/Money';
import { Checkbox, Dialog } from '@/src/shared/ui';
import local from './LoanPurpose.module.css';

/** "What will this pay for?": the baskets with something still to pay or
 *  save in the loan's month, each with a tick (design frame 251578). */
export function LoanPurposeList({ baskets, ticked, onToggle, loan, loading }: { baskets: LoanBasket[]; ticked: ReadonlySet<string>; onToggle: (bucketId: string) => void; loan: number; loading: boolean }) {
  return (
    <fieldset className={local.field}>
      <legend className={local.legend}>What will this pay for?</legend>
      {loading ? (
        <p className={local.muted}>Loading your baskets</p>
      ) : baskets.length === 0 ? (
        <p className={local.muted}>Nothing is left to pay in that month. You can choose later, from the loan.</p>
      ) : (
        <ul className={local.list}>
          {baskets.map((b) => {
            const on = ticked.has(b.bucketId);
            return (
              <li key={b.bucketId}>
                {/* The whole card toggles; the check box inside stops its own click from counting twice. */}
                <div className={`${local.card} ${on ? local.on : ''}`} onClick={() => onToggle(b.bucketId)}>
                  <span className={local.text}>
                    <span className={local.name}>{b.name}</span>
                    <span className={local.muted}>{loanCoverLine(baskets, ticked, loan, b.bucketId)}</span>
                  </span>
                  <Checkbox checked={on} onChange={() => onToggle(b.bucketId)} label={`Pay for ${b.name}`} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className={local.note}>Baskets you tick show this loan as their income until it arrives.</p>
    </fieldset>
  );
}

/** The baskets of a month, and which ones a loan already pays for. */
export function useLoanBaskets(month: string, lineId: string | null) {
  const data = useBudget(month);
  const baskets = useMemo(() => (data.loading ? [] : loanBaskets(data.budget.items, lineId)), [data.loading, data.budget, lineId]);
  return { baskets, loading: data.loading };
}

export const toggled = (set: ReadonlySet<string>, id: string) => {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
};

/** Change what an expected loan pays for, from the loan. */
export function LoanPurposeDialog({ loan, onClose, onDone }: { loan: DebtSource; onClose: () => void; onDone: Done }) {
  const month = monthKeyOf(loan.expected?.date ?? loan.startDate);
  const { baskets, loading } = useLoanBaskets(month, debtFundingKey(loan.id));
  const [ticked, setTicked] = useState<ReadonlySet<string> | null>(null);
  const shown = ticked ?? new Set(baskets.filter((b) => b.linked).map((b) => b.bucketId));
  const { run, busy, error } = useWalletWriter();
  const save = async () => {
    const change = loanPurposeChanges(baskets, shown);
    if (!change.add.length && !change.remove.length) return onClose();
    const { ok } = await run((uid) => setLoanPurpose(uid, loan.id, month, change));
    if (!ok) return;
    onDone(shown.size ? `${loan.name} now pays for ${shown.size} ${shown.size === 1 ? 'basket' : 'baskets'}` : `${loan.name} pays for nothing yet`);
    onClose();
  };
  return (
    <Dialog open onClose={onClose} title="What it pays for" phone="page">
      <div className={styles.body}>
        <LoanPurposeList baskets={baskets} ticked={shown} onToggle={(id) => setTicked(toggled(shown, id))} loan={loan.expected?.amount ?? 0} loading={loading} />
        <Actions onCancel={onClose} onSave={() => void save()} busy={busy} error={error}>
          Save
        </Actions>
      </div>
    </Dialog>
  );
}
