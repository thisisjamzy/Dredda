'use client';

// Move dates (James, 27 December 2026): every item in a basket, or the ones
// chosen, to one day, for one month or from that month on. Amounts stay.

import { useState } from 'react';
import { amount, moveItemDates, monthWord, toDate, useWalletWriter, type BasketItemSource, type MoveScope } from '@/src/entities/Money';
import type { CadenceBasket } from '@/src/core/shared/budget/cadence';
import { Checkbox, DateField, Dialog, PressButton, Segmented } from '@/src/shared/ui';
import { Actions, type Done } from './parts';
import styles from './BudgetPlan.module.css';

export interface MoveRow {
  item: BasketItemSource;
  due: Date | null;
  planned: number;
  paid: boolean;
  /** Weekly items keep their own days. */
  movable: boolean;
}

type Props = {
  onClose: () => void;
  basket: { id: string; name: string; cadence: CadenceBasket | null; income: boolean };
  month: string;
  rows: MoveRow[];
  onDone: Done;
};

export function MoveDatesDialog({ onClose, basket, month, rows, onDone }: Props) {
  const word = monthWord(month);
  const first = rows.find((r) => r.due)?.due;
  const [day, setDay] = useState(`${month}-${String(first ? first.getDate() : 1).padStart(2, '0')}`);
  const [scope, setScope] = useState<MoveScope>('future');
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(rows.filter((r) => r.movable && !r.paid).map((r) => r.item.id)));
  const { run, busy, error } = useWalletWriter();
  const movable = rows.filter((r) => r.movable);
  const picked = movable.filter((r) => chosen.has(r.item.id));
  const n = toDate(day).getDate();
  const toggle = (id: string, on: boolean) =>
    setChosen((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const all = picked.length === movable.length;

  const save = async () => {
    const { ok } = await run((uid) =>
      moveItemDates(
        uid,
        basket.id,
        picked.map((r) => r.item),
        month,
        n,
        scope,
        basket.cadence,
      ),
    );
    if (!ok) return;
    onDone(`${picked.length === 1 ? picked[0].item.name : `${picked.length} items`} moved to the ${n}${scope === 'future' ? ` from ${word}` : ` in ${word}`}`);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Move dates" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>
          {basket.name}. Amounts stay as they are{scope === 'future' ? ', and months with a date of their own move too' : ''}.
        </p>
        <DateField label={basket.income ? 'Expected on' : 'New date'} value={day} onChange={setDay} />
        <Segmented
          label="Move them for"
          value={scope}
          onChange={setScope}
          options={[
            { value: 'month', label: `${word} only` },
            { value: 'future', label: `${word} and later` },
          ]}
        />
        <div className={styles.moveHead}>
          <span>
            {picked.length} of {movable.length} chosen
          </span>
          <PressButton className={styles.moveAll} onClick={() => setChosen(new Set(all ? [] : movable.map((r) => r.item.id)))}>
            {all ? 'Choose none' : 'Choose all'}
          </PressButton>
        </div>
        <ul className={styles.moveList}>
          {rows.map((r) => (
            <li key={r.item.id} className={styles.moveRow}>
              <Checkbox checked={chosen.has(r.item.id)} onChange={(on) => r.movable && toggle(r.item.id, on)} label={`Move ${r.item.name}`} />
              <span className={styles.moveText}>
                <span>{r.item.name}</span>
                <span className={styles.moveNote}>
                  {!r.movable ? 'Weekly: keeps its own days' : r.due ? `Now the ${r.due.getDate()}` : 'No date yet'}
                  {r.paid ? ', paid' : ''}
                </span>
              </span>
              <span className={styles.moveAmount}>{amount(r.planned)}</span>
            </li>
          ))}
        </ul>
        <Actions onCancel={onClose} onSave={save} busy={busy} error={error} disabled={picked.length === 0}>
          Move {picked.length === 1 ? 'it' : 'them'}
        </Actions>
      </div>
    </Dialog>
  );
}
