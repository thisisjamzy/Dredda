'use client';

// Categories: every one by money type, with what it covers. Add one,
// explain or rename one, or archive one at any time. Archived ones leave
// the pickers; the entries that used them keep them.

import { useState } from 'react';
import { Archive, Pencil, Plus, RotateCcw, Tag } from 'lucide-react';
import { CategoryDialog, categoryGroups, keepPreviewCategory, setCategoryArchived, useCategoryRows, useDone, useWalletWriter, type CategoryRow } from '@/src/entities/Money';
import { Button, PressButton } from '@/src/shared/ui';
import styles from './Settings.module.css';

export function CategoriesSection() {
  const { rows, loading, failed } = useCategoryRows();
  const [dialog, setDialog] = useState<null | { editing: CategoryRow | null; explain: boolean }>(null);
  const { run, preview } = useWalletWriter();
  const { done, toast } = useDone();

  if (loading) return <div className={styles.loading} aria-label="Loading your categories" />;
  if (failed) return <p className={styles.muted}>Your categories could not be loaded. Check your connection and open this page again.</p>;

  const live = rows.filter((r) => !r.archived);
  const archived = rows.filter((r) => r.archived).sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));

  const archive = async (row: CategoryRow, on: boolean) => {
    const { ok } = await run((uid) => setCategoryArchived(uid, row.id, on));
    if (!ok) return done('That did not save. Try again');
    if (preview) keepPreviewCategory({ ...row, archived: on });
    done(on ? `${row.name} is archived` : `${row.name} is back`);
  };

  const line = (row: CategoryRow) => (
    <li key={row.id} className={styles.archivedRow}>
      <span className={styles.checkIcon} aria-hidden>
        <Tag size={18} />
      </span>
      <span className={styles.listLabel}>
        <span className={styles.strong}>{row.name}</span>
        {row.notes ? (
          <span className={styles.caption}>{row.notes}</span>
        ) : row.archived ? null : (
          <button type="button" className={styles.inlineLink} onClick={() => setDialog({ editing: row, explain: true })}>
            Say what it covers
          </button>
        )}
      </span>
      <span className={styles.archivedActions}>
        {row.archived ? (
          <PressButton className={styles.restore} onClick={() => void archive(row, false)} aria-label={`Bring back ${row.name}`}>
            <RotateCcw size={16} aria-hidden />
            <span>Bring back</span>
          </PressButton>
        ) : (
          <>
            <PressButton className={styles.remove} onClick={() => setDialog({ editing: row, explain: false })} aria-label={`Edit ${row.name}`}>
              <Pencil size={16} aria-hidden />
              <span className={styles.removeWord}>Edit</span>
            </PressButton>
            <PressButton className={styles.remove} onClick={() => void archive(row, true)} aria-label={`Archive ${row.name}`}>
              <Archive size={16} aria-hidden />
              <span className={styles.removeWord}>Archive</span>
            </PressButton>
          </>
        )}
      </span>
    </li>
  );

  return (
    <div className={styles.form}>
      <div className={styles.categoriesHead}>
        <p className={styles.muted}>Say what each one covers, so the right one is picked every time. You can also add one while adding an entry or a basket item.</p>
        <Button block={false} onClick={() => setDialog({ editing: null, explain: false })}>
          <Plus size={18} aria-hidden />
          New category
        </Button>
      </div>
      {categoryGroups(live).map((g) => (
        <section key={g.type} aria-labelledby={`cat-${g.type}`} className={styles.categoryGroup}>
          <h3 id={`cat-${g.type}`} className={styles.groupTitle}>
            {g.label} <span className={styles.muted}>{g.rows.length}</span>
          </h3>
          {g.rows.length ? <ul className={styles.countList}>{g.rows.map(line)}</ul> : <p className={styles.muted}>None yet.</p>}
        </section>
      ))}
      {archived.length > 0 && (
        <section aria-labelledby="cat-archived" className={styles.categoryGroup}>
          <h3 id="cat-archived" className={styles.groupTitle}>
            Archived <span className={styles.muted}>{archived.length}</span>
          </h3>
          <ul className={styles.countList}>{archived.map(line)}</ul>
        </section>
      )}
      {dialog && <CategoryDialog onClose={() => setDialog(null)} onSaved={(r) => done(dialog.editing ? `${r.name} is saved` : `${r.name} is added`)} editing={dialog.editing} explain={dialog.explain} />}
      {toast}
    </div>
  );
}
