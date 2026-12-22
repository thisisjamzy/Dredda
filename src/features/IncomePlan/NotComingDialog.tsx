'use client';

import { useState } from 'react';
import { ShoppingBasket, Undo2 } from 'lucide-react';
import type { ItemMonth } from '@/src/core/shared/budget/monthBudget';
import { Actions, amount, changeFor, forecastLater, forecastNotComing, formStyles, Note, shareOf, shortDay, toDate, useWalletWriter, type Done } from '@/src/entities/Money';
import { DateField, Dialog, RadioCards, Segmented } from '@/src/shared/ui';
import type { Forecast } from './ArrivedDialog';

/** It is not coming (design page Income): it comes later, or not at all, and what happens to its plan. */
export function NotComingDialog({ onClose, now, forecast: f, uses, onDone }: { onClose: () => void; now: Date; forecast: Forecast; uses: ItemMonth[]; onDone: Done }) {
  const [way, setWay] = useState<'later' | 'never'>('later');
  const [day, setDay] = useState('');
  const [plan, setPlan] = useState<'keep' | 'out'>('keep');
  const [tried, setTried] = useState(false);
  const { run, busy, error } = useWalletWriter();
  const waiting = uses.reduce((s, u) => s + shareOf(u, f.id), 0);
  const baskets = [...new Set(uses.map((u) => u.bucketName))].join(' and ');
  const problem = way === 'later' ? (!day ? 'Choose the new day.' : toDate(day) < new Date(now.getFullYear(), now.getMonth(), now.getDate()) ? 'Choose today or a later day.' : null) : null;

  const save = async () => {
    setTried(true);
    if (problem) return;
    const { ok } = await run((uid) => (way === 'later' ? forecastLater(uid, { debtId: f.debtId, id: f.id, expectedOn: f.date }, toDate(day), uses) : forecastNotComing(uid, { debtId: f.debtId, id: f.id, expectedOn: f.date }, { changes: uses.map((u) => changeFor(u, f.id, 0)), takeOut: plan === 'out' })));
    if (!ok) return;
    onDone(way === 'later' ? `${f.name} is now expected on ${shortDay(toDate(day))}` : `${f.name} is not coming`);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="It is not coming" phone="page">
      <div className={formStyles.body}>
        <p className={formStyles.lead}>
          {f.name}, {amount(f.amount)}
        </p>
        <Segmented
          quiet
          label="What happened"
          value={way}
          onChange={setWay}
          options={[
            { value: 'later', label: 'Coming later' },
            { value: 'never', label: 'Not coming' },
          ]}
        />
        {way === 'later' ? (
          <>
            <DateField label="New day" value={day} onChange={setDay} placeholder="Choose" />
            {uses.length > 0 && <Note>If it moves to another month, the one-time things it pays for move there with it.</Note>}
          </>
        ) : (
          <>
            {uses.length > 0 && (
              <RadioCards
                label={`What about its plan? ${amount(waiting)} of ${baskets} was waiting for it`}
                value={plan}
                onChange={setPlan}
                options={[
                  { value: 'keep', title: 'Keep the items', note: `They stay on ${baskets} as not paid for yet, so you can plan them from another income.`, icon: ShoppingBasket },
                  { value: 'out', title: 'Take the items out', note: 'They leave that month of the basket and the budget. You can add them back.', icon: Undo2 },
                ]}
              />
            )}
            <Note>{f.debtId ? 'No income and no debt is recorded. Your wallets stay as they are. The loan is kept in your history as not received.' : 'No income is recorded. Your wallets stay as they are.'}</Note>
          </>
        )}
        <Actions onCancel={onClose} onSave={save} busy={busy} error={tried && problem ? problem : error}>
          {way === 'later' ? 'Change the day' : 'Mark as not coming'}
        </Actions>
      </div>
    </Dialog>
  );
}
