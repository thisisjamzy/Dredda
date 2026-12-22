'use client';

import { useMemo, useState } from 'react';
import { isDebtKey } from '@/src/core/shared/budget/funding';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { Actions, amount, formStyles, linkPayment, monthWord, Note, shortDay, useBudget, useWalletWriter, type Done } from '@/src/entities/Money';
import { Dialog, Select } from '@/src/shared/ui';

export interface LinkedPayment {
  id: string;
  name: string;
  date: Date;
  amount: number;
  item: { bucketId: string; itemId: string } | null;
  /** Undefined: whatever its item is planned from. Null: not from an income. */
  incomeId: string | null | undefined;
  /** The mark has no source: somebody said "not from an income" here. */
  said: boolean;
}

const NONE = 'none';
const PLAN = 'plan';

/** One payment: the planned item it paid for, and the income it was paid from. */
export function PaymentLinkDialog({ onClose, payment: p, onDone }: { onClose: () => void; payment: LinkedPayment; onDone: Done }) {
  const month = monthKeyOf(p.date);
  const { budget, loading } = useBudget(month);
  const [itemId, setItemId] = useState(p.item?.itemId ?? NONE);
  const [chosen, setIncome] = useState<string | null>(null);
  const { run, busy, error } = useWalletWriter();
  const items = useMemo(() => budget.items.filter((i) => i.type === 'Expense' && (!i.archived || i.itemId === p.item?.itemId)).sort((a, b) => a.name.localeCompare(b.name)), [budget, p.item]);
  const lines = useMemo(() => budget.items.filter((i) => i.type === 'Income'), [budget]);
  const item = items.find((i) => i.itemId === itemId) ?? null;
  const follows = p.item && (p.incomeId === undefined || (!p.said && item?.funding.some((f) => isDebtKey(f.lineId))));
  const income = chosen ?? p.incomeId ?? (follows ? PLAN : NONE);
  const from = (item?.funding ?? []).map((f) => budget.items.find((i) => i.itemId === f.lineId)?.name).filter(Boolean).join(' and ');
  const gone = p.item && itemId === p.item.itemId && !item;

  const save = async () => {
    const to = item ? { bucketId: item.bucketId, itemId: item.itemId } : gone ? p.item : null;
    const { ok, value } = await run((uid, ctx) => linkPayment(uid, p.id, { item: to, income: income === NONE ? null : income }, ctx));
    if (!ok) return;
    onDone(item ? `${p.name} linked to ${item.name}` : 'Saved', value ?? undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="What this paid for" phone="page">
      <div className={formStyles.body}>
        <p className={formStyles.lead}>
          {p.name}, {amount(p.amount)} on {shortDay(p.date)}
        </p>
        <Select
          showLabel
          label="Planned item"
          value={itemId}
          options={[{ value: NONE, label: 'Nothing planned' }, ...(gone ? [{ value: itemId, label: 'The item it is on now' }] : []), ...items.map((i) => ({ value: i.itemId, label: `${i.name}, ${i.bucketName}` }))]}
          onChange={(v) => {
            setItemId(v);
            setIncome(v === NONE ? NONE : PLAN);
          }}
        />
        <Select
          showLabel
          label="Paid from"
          value={income}
          options={[
            ...(itemId !== NONE ? [{ value: PLAN, label: from ? `As planned: ${from}` : 'As planned (no income yet)' }] : []),
            ...lines.map((l) => ({ value: l.itemId, label: l.name })),
            { value: NONE, label: 'Not from an income' },
          ]}
          onChange={setIncome}
        />
        <Note>The amount, the day and your wallets stay as they are. Only what it counts for in {monthWord(month)} changes.</Note>
        <Actions onCancel={onClose} onSave={save} busy={busy} disabled={loading} error={error}>
          Save
        </Actions>
      </div>
    </Dialog>
  );
}
