'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus, Search, ShoppingBasket } from 'lucide-react';
import { assignTransactionToItem } from '@/src/core/shared/firestore/aggregation';
import { useCurrencyContext } from '@/src/core/shared/firestore/queries';
import type { FirestoreTransaction } from '@/src/core/shared/firestore/types';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { useBucketItemOptions, type BucketItemOption } from '@/src/core/shared/hooks/useBucketItemOptions';
import { monthName, type LedgerRow } from '@/src/entities/Money';
import { dayKey } from '@/src/shared/lib/dates';
import { usePreview } from '@/src/shared/lib/usePreview';
import { AnchoredMenu, Button } from '@/src/shared/ui';
import styles from './AddToBasket.module.css';

// The preview's choices, from the design.
const SAMPLE_OPTIONS: BucketItemOption[] = [
  { key: 'data', link: { bucketId: 'bills', itemId: 'data' }, label: 'Monthly bills: Phone data', group: 'Monthly bills', itemName: 'Phone data', planned: true, retired: false },
  { key: 'extras', link: { bucketId: 'onetime', itemId: 'extras' }, label: 'One-time: December extras', group: 'One-time', itemName: 'December extras', planned: true, retired: false },
];

/** For spending that was not planned: put it in a basket item now, so it
 *  counts as planned there for its month. */
export function AddToBasket({ row, doc, onDone }: { row: LedgerRow; doc: FirestoreTransaction | null; onDone?: () => void }) {
  const { user } = useFirebaseUser();
  const { ctx } = useCurrencyContext();
  const preview = usePreview();
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const live = useBucketItemOptions({ categoryId: doc?.categoryId ?? '', dateValue: doc ? dayKey(row.date) : '', current: doc?.bucketItem });
  const options = preview ? SAMPLE_OPTIONS : live;

  const shown = useMemo(() => {
    const w = words.trim().toLowerCase();
    const found = options.filter((o) => !o.retired && (!w || o.label.toLowerCase().includes(w)));
    return [...found.filter((o) => o.planned), ...found.filter((o) => !o.planned)];
  }, [options, words]);

  async function pick(option: BucketItemOption) {
    setOpen(false);
    if (preview) return onDone?.();
    if (!user || !doc) return;
    setBusy(true);
    setProblem(null);
    try {
      await assignTransactionToItem(user.uid, doc, option.link, ctx);
      onDone?.();
    } catch (caught) {
      setProblem(caught instanceof Error ? caught.message : 'It could not be added. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.anchor}>
        <Button variant="accent" loading={busy} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <ShoppingBasket size={20} aria-hidden />
          Add to a basket
        </Button>
        <AnchoredMenu open={open} onClose={() => setOpen(false)} label="Choose a basket" className={styles.menu}>
          <label className={styles.search}>
            <Search size={18} aria-hidden />
            <input className={styles.searchInput} placeholder="Search baskets" aria-label="Search baskets" value={words} onChange={(e) => setWords(e.target.value)} />
          </label>
          <ul className={styles.list}>
            {shown.map((o) => (
              <li key={o.key}>
                <button type="button" role="menuitem" className={styles.option} onClick={() => pick(o)}>
                  <ShoppingBasket size={20} aria-hidden className={styles.red} />
                  <span className={styles.text}>
                    <span>{o.group}</span>
                    <span className={styles.hint}>
                      {o.itemName}
                      {o.planned ? '' : `, not planned for ${monthName(row.date)}`}
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className={styles.empty}>No basket has an item for {row.category || 'this'} yet.</li>}
            <li>
              <Link role="menuitem" className={styles.option} href={`/transactions?newItem=1&from=${encodeURIComponent(row.id)}${preview ? '&preview' : ''}`}>
                <Plus size={20} aria-hidden className={styles.red} />
                <span className={styles.text}>
                  <span>New basket item</span>
                  <span className={styles.hint}>Add {row.title} to a basket</span>
                </span>
              </Link>
            </li>
          </ul>
        </AnchoredMenu>
      </div>
      <p className={styles.note}>It then counts as planned in that basket for {monthName(row.date)}.</p>
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
