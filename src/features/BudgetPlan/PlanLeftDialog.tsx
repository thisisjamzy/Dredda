'use client';

import { useState } from 'react';
import { ShoppingBasket, Vault, Wallet } from 'lucide-react';
import { amount, amountOfEntry, fcfa, firstSplit, planMoves, saveMoves, undoMoves, unit, useWalletWriter, type PlanPlace } from '@/src/entities/Money';
import { Button, Dialog, Select } from '@/src/shared/ui';
import { AmountRow, type Done } from './parts';
import styles from './BudgetPlan.module.css';

type Props = {
  onClose: () => void;
  month: string;
  /** What is not planned yet. */
  total: number;
  suggested: PlanPlace[];
  others: PlanPlace[];
  onDone: Done;
};

const ICON = { expense: ShoppingBasket, savings: Vault };

/** "Plan 56 000 FCFA": gives what is not planned yet a job, starting from a split the baskets suggest. */
export function PlanLeftDialog({ onClose, month, total, suggested, others, onDone }: Props) {
  const [rows, setRows] = useState(() => {
    const first = suggested.slice(0, 3);
    const split = firstSplit(total, first);
    return first.map((place, n) => ({ place, text: split[n] > 0 ? String(split[n]) : '' }));
  });
  const [free, setFree] = useState('');
  const { run, busy, error } = useWalletWriter();
  const given = rows.reduce((s, r) => s + amountOfEntry(r.text), 0);
  const left = total - given - amountOfEntry(free);
  const rest = [...suggested, ...others].filter((p) => !rows.some((r) => r.place.basketId === p.basketId));

  const save = async () => {
    const moves = planMoves(
      month,
      rows.map((r) => ({ place: r.place, amount: amountOfEntry(r.text) })),
    );
    const { ok, value } = await run((uid, ctx) => saveMoves(uid, moves, 'reallocate_leftover', ctx));
    if (!ok) return;
    onDone(`${fcfa(given)} planned`, value ? (uid) => undoMoves(uid, value) : undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={`Plan ${fcfa(total)}`} phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>{suggested.length ? 'We filled in a split from what your baskets still need. Change it if you like.' : 'Choose the baskets it should go to.'}</p>
        <ul className={styles.rows}>
          {rows.map((r, n) => (
            <AmountRow key={r.place.basketId} icon={ICON[r.place.flow]} name={r.place.name} note={r.place.note} value={r.text} onChange={(text) => setRows((all) => all.map((x, i) => (i === n ? { ...x, text } : x)))} />
          ))}
          <AmountRow icon={Wallet} name="Keep it free" note="For surprises" value={free} onChange={setFree} />
        </ul>
        {rest.length > 0 && (
          <Select
            label="Another basket"
            value=""
            display="Another basket"
            options={rest.map((p) => ({ value: p.basketId, label: p.name }))}
            onChange={(id) => {
              const place = rest.find((p) => p.basketId === id);
              if (place) setRows((all) => [...all, { place, text: '' }]);
            }}
          />
        )}
        <p className={styles.foot}>
          <span>{left < -0.5 ? 'More than there is' : 'Still not planned'}</span>
          <strong className={styles.strong}>{amount(Math.abs(left))} {unit()}</strong>
        </p>
        {error && (
          <p className={styles.problem} role="alert">
            {error}
          </p>
        )}
        <Button onClick={save} loading={busy} disabled={given <= 0 || left < -0.5}>
          Plan it
        </Button>
      </div>
    </Dialog>
  );
}
