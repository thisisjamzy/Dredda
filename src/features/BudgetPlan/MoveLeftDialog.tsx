'use client';

import { useState } from 'react';
import { amount, AmountBox, amountOfEntry, monthWord, saveMoves, undoMoves, useWalletWriter, type LeftTargets } from '@/src/entities/Money';
import { ChoiceChips, Dialog, RadioCards, Select, type RadioCard } from '@/src/shared/ui';
import { Actions, type Done } from './parts';
import styles from './BudgetPlan.module.css';

type Where = 'basket' | 'savings' | 'next';
type Props = {
  onClose: () => void;
  item: { bucketId: string; itemId: string; month: string; name: string; left: number; walletName: string };
  targets: LeftTargets;
  onDone: Done;
};

const SHARES = [
  { value: '25', label: '25%' },
  { value: '50', label: '50%' },
  { value: '100', label: 'All' },
];

/** "Move what is left": to another basket, to savings, or into next month. */
export function MoveLeftDialog({ onClose, item, targets, onDone }: Props) {
  const word = monthWord(item.month);
  const { baskets, savings, nextMonth } = targets;
  const [basketId, setBasketId] = useState(baskets[0]?.id ?? '');
  const [savingsId, setSavingsId] = useState(savings[0]?.id ?? '');
  const into = savings.find((s) => s.id === savingsId);
  const options: RadioCard<Where>[] = [
    ...(baskets.length ? [{ value: 'basket' as const, title: 'Another basket', note: `Adds to what that basket has for ${word}` }] : []),
    ...(into ? [{ value: 'savings' as const, title: 'Savings', note: `Into ${into.name}${into.walletName ? `, in ${into.walletName}` : ''}` }] : []),
    ...(nextMonth ? [{ value: 'next' as const, title: 'Next month', note: `Adds to ${item.name} for ${monthWord(nextMonth.month)}` }] : []),
  ];
  const [where, setWhere] = useState<Where>(into ? 'savings' : (options[0]?.value ?? 'next'));
  const [text, setText] = useState(String(item.left));
  const { run, busy, error } = useWalletWriter();
  const n = amountOfEntry(text);
  const share = SHARES.find((s) => Math.abs((item.left * Number(s.value)) / 100 - n) < 1)?.value ?? '';
  const target = where === 'basket' ? baskets.find((b) => b.id === basketId) : where === 'savings' ? into : nextMonth ? { name: monthWord(nextMonth.month), place: nextMonth.place } : undefined;

  const save = async () => {
    if (!target) return;
    const from = { kind: 'item' as const, bucketId: item.bucketId, itemId: item.itemId, month: item.month };
    const { ok, value } = await run((uid, ctx) => saveMoves(uid, [{ month: item.month, from, to: target.place, amount: n }], 'reallocate_leftover', ctx));
    if (!ok) return;
    onDone(`${amount(n)} moved to ${target.name}`, value ? (uid) => undoMoves(uid, value) : undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Move what is left" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>
          {item.name} has {amount(item.left)} left from {word}
        </p>
        {options.length > 0 ? <RadioCards label="Where should it go?" value={where} options={options} onChange={setWhere} /> : <p>There is no other basket in {word} to move it to.</p>}
        {where === 'basket' && baskets.length > 0 && <Select label="Which basket?" showLabel value={basketId} options={baskets.map((b) => ({ value: b.id, label: b.name }))} onChange={setBasketId} />}
        {where === 'savings' && savings.length > 1 && <Select label="Which savings?" showLabel value={savingsId} options={savings.map((b) => ({ value: b.id, label: b.name }))} onChange={setSavingsId} />}
        <ChoiceChips label="How much?" value={share} options={SHARES} onChange={(v) => setText(String(Math.round((item.left * Number(v)) / 100)))} />
        <AmountBox value={text} onChange={setText} />
        <p className={styles.hint}>It is recorded as a move between baskets, with Undo. No money leaves {item.walletName || 'your wallet'} until you transfer it.</p>
        <Actions onCancel={onClose} onSave={save} busy={busy} error={error ?? (n > item.left + 0.5 ? `There is only ${amount(item.left)} left.` : null)} disabled={!target || n <= 0 || n > item.left + 0.5}>
          Move {amount(n)}
        </Actions>
      </div>
    </Dialog>
  );
}
