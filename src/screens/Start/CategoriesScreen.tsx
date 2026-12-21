'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, Plus, Trash2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { ensureFirstCheckIn } from '@/src/entities/CheckIn';
import { CategoryDialog, seedCategories, setCategoryArchived, updateCategory, useCategoryRows, type CategoryRow } from '@/src/entities/Money';
import { markOnboarding, STARTER_CATEGORIES } from '@/src/entities/Session';
import { reveal, revealFrom } from '@/src/shared/motion/tokens';
import { Button, PressButton } from '@/src/shared/ui';
import { SkipLink, StartShell } from '@/src/widgets/StartShell';
import { useStartUser } from './useStartUser';
import styles from './Start.module.css';

const GROUPS = [
  { type: 'Expense' as const, label: 'Spending' },
  { type: 'Income' as const, label: 'Income' },
];

const starterRows = (): CategoryRow[] =>
  STARTER_CATEGORIES.flatMap((g) => g.names.map((name) => ({ id: `start-${name}`, name, type: g.type, notes: '', archived: false })));

/** One category as a chip: tap to rename it in place, × to remove it. */
function Chip({ row, onRename, onRemove }: { row: CategoryRow; onRename: (name: string) => void; onRemove: () => void }) {
  const [name, setName] = useState<string | null>(null);
  if (name !== null) {
    const done = () => {
      if (name.trim() && name.trim() !== row.name) onRename(name.trim());
      setName(null);
    };
    return (
      <form
        className={`${styles.chip} ${styles.chipEditing}`}
        onSubmit={(e) => {
          e.preventDefault();
          done();
        }}
      >
        <input
          className={styles.chipInput}
          aria-label={`New name for ${row.name}`}
          value={name}
          // Opened by a tap on purpose, so it takes the cursor.
          autoFocus
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setName(null)}
          size={Math.max(4, name.length)}
        />
        <button type="submit" className={styles.chipSave} aria-label="Save the name">
          <Check size={14} strokeWidth={3} aria-hidden />
        </button>
      </form>
    );
  }
  return (
    <span className={styles.chip}>
      <button type="button" className={styles.chipName} onClick={() => setName(row.name)} aria-label={`Rename ${row.name}`}>
        {row.name}
      </button>
      <button type="button" className={styles.chipRemove} onClick={onRemove} aria-label={`Remove ${row.name}`}>
        <X size={14} aria-hidden />
      </button>
    </span>
  );
}

/** First start, Your categories (build brief D1). */
export function CategoriesScreen() {
  const router = useRouter();
  const { user, preview } = useStartUser();
  const uid = preview ? null : (user?.uid ?? null);
  const live = useCategoryRows();
  const [sample, setSample] = useState<CategoryRow[]>(starterRows);
  const [removed, setRemoved] = useState<CategoryRow | null>(null);
  const [adding, setAdding] = useState<'Expense' | 'Income' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const keep = preview ? '?preview' : '';

  // A new account has no categories (Dreda makes none): start it with the design's list.
  useEffect(() => {
    if (uid) seedCategories(uid, STARTER_CATEGORIES).catch(() => undefined);
  }, [uid]);

  const rows = useMemo(() => (preview ? sample : live.rows).filter((r) => !r.archived), [preview, sample, live.rows]);

  const rename = async (row: CategoryRow, name: string) => {
    if (preview) return setSample((all) => all.map((r) => (r.id === row.id ? { ...r, name } : r)));
    if (!uid) return;
    setError(null);
    await updateCategory(uid, row.id, name, row.type, row.notes).catch(() => setError('That name was not saved. Try again.'));
  };

  const archive = async (row: CategoryRow, archived: boolean) => {
    if (preview) setSample((all) => all.map((r) => (r.id === row.id ? { ...r, archived } : r)));
    else if (uid) await setCategoryArchived(uid, row.id, archived).catch(() => setError('That did not save. Try again.'));
    setRemoved(archived ? row : null);
  };

  const goOn = async (how: 'done' | 'skip') => {
    setBusy(true);
    if (uid) {
      if (how === 'done') await markOnboarding(uid, 'categoriesDoneAt').catch(() => undefined);
      await ensureFirstCheckIn(uid, new Date()).catch(() => undefined);
    }
    router.push(`/check-in${keep}`);
  };

  return (
    <StartShell skip={<SkipLink onClick={() => goOn('skip')} />}>
      <motion.div className={styles.stack} initial={revealFrom} animate={{ opacity: 1, y: 0, transition: reveal }}>
        <header className={styles.words}>
          <h1 className={styles.title}>Your categories</h1>
          <p className={styles.lead}>We start you with these. Keep them, rename one by tapping it, remove what you do not need, or add your own.</p>
        </header>
        {GROUPS.map((g) => (
          <section key={g.type} className={styles.group} aria-label={g.label}>
            <h2 className={styles.groupLabel}>{g.label}</h2>
            <div className={styles.chips}>
              {rows
                .filter((r) => r.type === g.type)
                .map((r) => (
                  <Chip key={r.id} row={r} onRename={(name) => rename(r, name)} onRemove={() => archive(r, true)} />
                ))}
              <button type="button" className={styles.addChip} onClick={() => setAdding(g.type)}>
                <Plus size={14} aria-hidden />
                Add a category
              </button>
            </div>
          </section>
        ))}
        {error && (
          <p className={styles.problem} role="alert">
            {error}
          </p>
        )}
        {removed && (
          <div className={styles.removed} role="status">
            <Trash2 size={16} aria-hidden />
            <span>{removed.name} removed</span>
            <button type="button" className={styles.undo} onClick={() => archive(removed, false)}>
              Undo
            </button>
          </div>
        )}
        <div className={styles.actions}>
          <PressButton className={styles.back} aria-label="Back" onClick={() => router.push(`/start/tour/4${keep}`)}>
            <ArrowLeft size={18} aria-hidden />
          </PressButton>
          <Button onClick={() => goOn('done')} loading={busy}>
            Keep these
          </Button>
        </div>
      </motion.div>
      {adding && (
        <CategoryDialog
          type={adding}
          onClose={() => setAdding(null)}
          onSaved={(row) => {
            if (preview) setSample((all) => [...all, row]);
            setAdding(null);
          }}
        />
      )}
    </StartShell>
  );
}
