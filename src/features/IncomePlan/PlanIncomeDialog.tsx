'use client';

import { useState } from 'react';
import { addMonths, monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { Actions, amount, formStyles, monthWord, Note, saveIncomePlan, useIncome, useWalletWriter, type Done } from '@/src/entities/Money';
import { Dialog, Segmented, Select } from '@/src/shared/ui';
import { LeftBox, UsesEditor, type Open } from './UsesEditor';
import { usePlanUses } from './usePlanUses';

const NO_END = 'none';

/** Plan this income (design page Income): how much of it goes where, every month or in one month only. */
export function PlanIncomeDialog({ onClose, month: first, line, onDone }: { onClose: () => void; month: string; line: { id: string; name: string; sub: string; repeats: boolean; /** A forecast is in no budget, so its amount is given. */ total?: number }; onDone: Done }) {
  const [scope, setScope] = useState<'future' | 'month'>(line.repeats ? 'future' : 'month');
  const [month, setMonth] = useState(first);
  const [until, setUntil] = useState(NO_END);
  const [open, setOpen] = useState<Open>(null);
  const data = useIncome(month, line.id);
  const plan = usePlanUses(data.budget.items, line.id);
  const { run, busy, error } = useWalletWriter();
  const own = data.budget.items.find((i) => i.itemId === line.id && i.type === 'Income');
  const total = line.total ?? Math.max(own?.available ?? 0, own?.actual ?? 0);
  const left = total - plan.used;
  const word = monthWord(month);
  const from = monthKeyOf(data.now) < first ? monthKeyOf(data.now) : first;
  const months = Array.from({ length: 13 }, (_, n) => addMonths(from, n)).map((m) => ({ value: m, label: monthWord(m, true) }));
  const repeats = line.repeats && scope === 'future';

  const save = async () => {
    const changes = plan.changes;
    if (!changes.length) return onClose();
    const { ok, value } = await run((uid) => saveIncomePlan(uid, { month, scope: repeats ? 'future' : 'month', until: until === NO_END || until < month ? null : until, changes }));
    if (!ok) return;
    onDone(`${line.name} planned${repeats ? ` from ${word}` : ` for ${word}`}`, value ?? undefined);
    onClose();
  };

  return (
    <Dialog open onClose={open ? () => {} : onClose} title="Plan this income" phone="page">
      <div className={formStyles.body}>
        <p className={formStyles.lead}>{line.sub}</p>
        {line.repeats && (
          <>
            <Segmented
              label="Plan it for"
              value={scope}
              onChange={setScope}
              options={[
                { value: 'future', label: 'Every month' },
                { value: 'month', label: 'One month only' },
              ]}
            />
            <div className={formStyles.pair}>
              <Select showLabel label={repeats ? 'Starting' : 'Month'} value={month} options={months} onChange={setMonth} />
              {repeats && <Select showLabel label="Until" value={until !== NO_END && until < month ? NO_END : until} options={[{ value: NO_END, label: 'No end' }, ...months.filter((m) => m.value >= month)]} onChange={setUntil} />}
            </div>
          </>
        )}
        {data.loading ? (
          <p className={formStyles.lead}>Loading {word}</p>
        ) : (
          <>
            <LeftBox label="Left to plan" note={`of ${amount(total)}${repeats ? ' a month' : line.total !== undefined ? ' if it comes' : ` in ${word}`}`} left={left} />
            <UsesEditor title="What it pays for" data={data} lineId={line.id} total={total} plan={plan} open={open} onOpen={setOpen} />
            {left > 0.5 && <Note>{amount(left)} stays as Not planned yet. You can come back to it any time.</Note>}
            {left < -0.5 && <Note>The plan uses {amount(-left)} more than comes in. Make an amount smaller, or take something out.</Note>}
          </>
        )}
        <Actions onCancel={onClose} onSave={save} busy={busy} error={error} disabled={data.loading || left < -0.5}>
          Save plan
        </Actions>
      </div>
    </Dialog>
  );
}
