'use client';

import { useState } from 'react';
import { Search } from 'lucide-react';
import { amount, amountOfEntry, monthWord, saveMoves, takeFrom, undoMoves, useWalletWriter, type CoverSource } from '@/src/entities/Money';
import { Dialog } from '@/src/shared/ui';
import { Actions, AmountRow, Sums, type Done } from './parts';
import styles from './BudgetPlan.module.css';

type Props = {
  onClose: () => void;
  item: { bucketId: string; itemId: string; month: string; name: string; planned: number; over: number; toCover: number };
  sources: CoverSource[];
  onDone: Done;
};

/** "Cover the overspend": takes it from baskets with money left in the same month. */
export function CoverDialog({ onClose, item, sources, onDone }: Props) {
  const [typed, setTyped] = useState<Record<string, string>>(() => {
    const first = takeFrom(
      item.toCover,
      sources.map((s) => ({ place: s.key, room: s.room })),
    );
    return Object.fromEntries(first.map((f) => [f.place, String(f.amount)]));
  });
  const [search, setSearch] = useState('');
  const { run, busy, error } = useWalletWriter();
  const word = monthWord(item.month);
  const n = (key: string) => amountOfEntry(typed[key] ?? '');
  const covered = sources.reduce((s, x) => s + n(x.key), 0);
  const tooMuch = sources.find((s) => n(s.key) > s.room + 0.5);
  const shown = sources.filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase()));
  const past = covered > item.toCover + 0.5;

  const save = async () => {
    const to = { kind: 'item' as const, bucketId: item.bucketId, itemId: item.itemId, month: item.month };
    const moves = sources.flatMap((s) => takeFrom(n(s.key), s.places).map((p) => ({ month: item.month, from: p.place, to, amount: p.amount })));
    const { ok, value } = await run((uid, ctx) => saveMoves(uid, moves, 'cover_overspend', ctx));
    if (!ok) return;
    onDone(`${amount(covered)} moved to ${item.name}`, value ? (uid) => undoMoves(uid, value) : undefined);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title="Cover the overspend" phone="page">
      <div className={styles.body}>
        <p className={styles.lead}>
          {item.name} went {amount(item.over)} over its {amount(item.planned)} for {word}. Take it from baskets with money left.
        </p>
        {sources.length === 0 ? (
          <p>No basket has money left in {word}. You can still say why it happened.</p>
        ) : (
          <>
            <label className={styles.search}>
              <Search size={18} aria-hidden />
              <input type="search" placeholder="Search baskets" aria-label="Search baskets" value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
            <ul className={`${styles.rows} ${styles.lined}`}>
              {shown.map((s) => (
                <AmountRow key={s.key} name={s.name} note={s.note} value={typed[s.key] ?? ''} lit onChange={(v) => setTyped((t) => ({ ...t, [s.key]: v }))} />
              ))}
            </ul>
            {shown.length === 0 && <p className={styles.hint}>No basket with that name has money left.</p>}
            <Sums
              lines={[
                ['To cover', item.toCover],
                ['Covered', covered],
                ['Still to cover', Math.max(0, item.toCover - covered)],
              ]}
            />
          </>
        )}
        <Actions onCancel={onClose} onSave={save} busy={busy} error={error ?? (tooMuch ? `${tooMuch.name} has only ${amount(tooMuch.room)} left.` : past ? 'That is more than it went over.' : null)} disabled={covered <= 0 || Boolean(tooMuch) || past}>
          Move {amount(covered)}
        </Actions>
      </div>
    </Dialog>
  );
}
