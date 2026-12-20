'use client';

import { useEffect, useState } from 'react';
import { Info, RotateCcw, ShoppingBasket, Trash2 } from 'lucide-react';
import { Actions, archivedLine, deleteArchivedBasket, linkedBasketPayments, restoreBasket, useArchivedBaskets, useDone, useWalletWriter, type ArchivedBasket } from '@/src/entities/Money';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import { Dialog, PressButton, PressLink } from '@/src/shared/ui';
import styles from './Settings.module.css';

/** Archived baskets (design page Settings, section 8): restore one, or delete it for good. */
export function ArchivedSection() {
  const { loading, failed, baskets } = useArchivedBaskets();
  const [gone, setGone] = useState<string[]>([]);
  const [deleting, setDeleting] = useState<ArchivedBasket | null>(null);
  const { run } = useWalletWriter();
  const { done, toast } = useDone();
  if (loading) return <div className={styles.loading} aria-label="Loading your archived baskets" />;
  if (failed) return <p className={styles.muted}>Your archived baskets could not be loaded. Check your connection and open this page again.</p>;
  // The sample writes nothing, so what was restored or deleted leaves the list here.
  const shown = baskets.filter((b) => !gone.includes(b.id));

  const restore = async (b: ArchivedBasket) => {
    const { ok } = await run((uid) => restoreBasket(uid, b.id));
    if (!ok) return done('It could not be restored. Try again');
    setGone((g) => [...g, b.id]);
    done(`${b.name} is back in your baskets`);
  };

  return (
    <div className={styles.form}>
      {shown.length === 0 ? (
        <p className={styles.muted}>
          No archived baskets.{' '}
          <PressLink href="/baskets" className={styles.redLink}>
            Go to your baskets
          </PressLink>
        </p>
      ) : (
        <ul className={styles.countList}>
          {shown.map((b) => (
            <li key={b.id} className={styles.archivedRow}>
              <span className={styles.checkIcon} aria-hidden>
                <ShoppingBasket size={18} />
              </span>
              <span className={styles.listLabel}>
                <span className={styles.strong}>{b.name}</span>
                <span className={styles.caption}>{archivedLine(b)}</span>
              </span>
              <span className={styles.archivedActions}>
                <PressButton className={styles.restore} onClick={() => void restore(b)} aria-label={`Restore ${b.name}`}>
                  <RotateCcw size={16} aria-hidden />
                  <span>Restore</span>
                </PressButton>
                <PressButton className={styles.remove} onClick={() => setDeleting(b)} aria-label={`Delete ${b.name}`}>
                  <Trash2 size={16} aria-hidden />
                  <span className={styles.removeWord}>Delete</span>
                </PressButton>
              </span>
            </li>
          ))}
        </ul>
      )}
      {deleting && (
        <DeleteDialog
          basket={deleting}
          onClose={() => setDeleting(null)}
          onDone={() => {
            setGone((g) => [...g, deleting.id]);
            done(`${deleting.name} is deleted`);
          }}
        />
      )}
      {toast}
    </div>
  );
}

function DeleteDialog({ basket: b, onClose, onDone }: { basket: ArchivedBasket; onClose: () => void; onDone: () => void }) {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const [linked, setLinked] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const { run, busy, error } = useWalletWriter();
  useEffect(() => {
    if (preview === null || (!preview && !user)) return;
    let live = true;
    linkedBasketPayments(preview ? null : user!.uid, b.id)
      .then((n) => live && setLinked(n))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [preview, user, b.id]);

  const remove = async () => {
    const { ok } = await run((uid) => deleteArchivedBasket(uid, b.id));
    if (!ok) return;
    onDone();
    onClose();
  };
  const payments = (n: number) => `${n} ${n === 1 ? 'payment' : 'payments'}`;

  return (
    <Dialog open onClose={onClose} title={`Delete ${b.name}?`} phone="page">
      <div className={styles.form}>
        <p className={styles.muted}>This cannot be undone.</p>
        {failed ? (
          <p className={styles.note}>What is linked to it could not be read. Check your connection and try again.</p>
        ) : linked === null ? (
          <p className={styles.muted}>Checking what is linked to it...</p>
        ) : (
          <p className={styles.note}>
            <Info size={18} aria-hidden />
            <span>
              {linked === 0
                ? 'Nothing was paid from it, so nothing else changes.'
                : `${payments(linked)} ${linked === 1 ? 'is' : 'are'} linked to it. Dredda keeps a basket while payments point to it, so your history stays right. It stays archived; unlink the payments first to delete it.`}
            </span>
          </p>
        )}
        <Actions onCancel={onClose} onSave={() => void remove()} busy={busy} error={error} disabled={linked !== 0}>
          Delete basket
        </Actions>
      </div>
    </Dialog>
  );
}
