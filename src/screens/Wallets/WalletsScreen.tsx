'use client';

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, BarChart3, Lock, Pencil, Plus, Tag, WalletCards, type LucideIcon } from 'lucide-react';
import { filterCount } from '@/src/core/shared/listQuery/engine';
import { useListQuery, useQueried } from '@/src/core/shared/listQuery/useListQuery';
import { amount, fcfa, takeDelete, undoDeleteWallet, useWallets, useWalletWriter, walletCount, walletFields, WALLET_DEFAULTS, WALLETS_LIST_ID, type DeleteDone } from '@/src/entities/Money';
import { AddFilter, FilterChips, type FieldLook } from '@/src/features/SortAndFilter';
import { CreateWalletDialog } from '@/src/features/CreateWallet';
import { MoneyToMove } from '@/src/widgets/HomeSections';
import { MoneySits } from '@/src/widgets/WalletsOverview';
import { WalletGrid } from '@/src/widgets/WalletGrid';
import { usePreview } from '@/src/shared/lib/usePreview';
import { Button, IconButton, PressButton, PressLink, Toast } from '@/src/shared/ui';
import styles from './Wallets.module.css';

const ICONS: Record<string, LucideIcon> = { type: WalletCards, spendable: Lock, use: Tag, amount: BarChart3, name: Pencil };

/** Wallets (design page 90996, section 1): where the money sits, the money
 *  to move for this month's bills, and every wallet as a card. */
export function WalletsScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const preview = usePreview();
  const data = useWallets();
  const { wallets, split, move, now, loading } = data;
  const [creating, setCreating] = useState(params.get('new') === '1');
  const [fresh, setFresh] = useState<string | null>(null);
  // A wallet deleted on its own page arrives here with its Undo.
  const [deleted, setDeleted] = useState(() => takeDelete());
  const [toast, setToast] = useState<string | null>(() => (deleted ? `${deleted.name} deleted` : null));
  const writer = useWalletWriter();

  const fields = useMemo(() => walletFields(wallets), [wallets]);
  const list = useListQuery({ listId: WALLETS_LIST_ID, fields, defaults: WALLET_DEFAULTS });
  const shown = useQueried(wallets, fields, list.query);
  const filtered = filterCount(list.query) > 0 || list.query.search.trim() !== '';
  const look: FieldLook = { icons: ICONS, now, money: amount };
  const walletName = (id: string) => wallets.find((w) => w.id === id)?.name ?? 'A wallet';
  const undo = async (done: DeleteDone | null) => {
    if (!done) return;
    await writer.run((uid, ctx) => undoDeleteWallet(uid, done, ctx));
  };

  const header = (
    <header className={styles.header}>
      <div className={styles.titleRow}>
        <PressLink href="/home" className={styles.back} aria-label="Back to Home">
          <ArrowLeft size={20} aria-hidden />
        </PressLink>
        <div className={styles.titles}>
          <h1 className={styles.h1}>Wallets</h1>
          {!loading && wallets.length > 0 && (
            <p className={styles.count}>
              {walletCount(wallets.length)}, {fcfa(split.total)} in all
            </p>
          )}
        </div>
        <span className={styles.phoneOnly}>
          <IconButton icon={Plus} label="New wallet" tone="accent" onClick={() => setCreating(true)} />
        </span>
      </div>
    </header>
  );

  const dialog = (
    <CreateWalletDialog
      open={creating}
      onClose={() => setCreating(false)}
      wallets={wallets}
      onSeeAll={(id) => {
        setFresh(id);
        if (params.get('new')) router.replace('/wallets', { scroll: false });
      }}
    />
  );

  if (!loading && wallets.length === 0)
    return (
      <div className={`container ${styles.page}`}>
        {header}
        <section className={styles.emptyAll} aria-labelledby="first-wallet">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/login/pattern-white.svg" alt="" className={styles.emptyArt} />
          <h2 id="first-wallet" className={styles.emptyTitle}>
            Add your first wallet
          </h2>
          <p className={styles.muted}>A wallet is anywhere you keep money: a bank account, mobile money, a card, or cash in your bag.</p>
          <Button block={false} onClick={() => setCreating(true)}>
            New wallet
          </Button>
        </section>
        {dialog}
      </div>
    );

  return (
    <div className={`container ${styles.page}`}>
      {header}
      <div className={styles.layout}>
        <div className={styles.side}>
          <MoneySits wallets={wallets} total={split.total} />
          <div className={styles.move}>
            <MoneyToMove move={move} walletName={walletName} />
          </div>
        </div>
        <WalletGrid
          wallets={loading ? [] : shown}
          fresh={fresh}
          onNew={() => setCreating(true)}
          tools={<AddFilter list={list} look={look} as="icon" />}
          chips={
            filtered ? (
              <div className={styles.chips}>
                <FilterChips list={list} look={look} />
                <PressButton className={styles.clear} onClick={list.clearFilters}>
                  Clear
                </PressButton>
              </div>
            ) : null
          }
          empty={
            loading ? (
              <div className={styles.skeleton} aria-label="Loading wallets" />
            ) : (
              <p className={styles.noneMatch}>
                No wallets match these filters.{' '}
                <PressButton className={styles.link} onClick={list.clearFilters}>
                  Clear them
                </PressButton>
              </p>
            )
          }
        />
      </div>
      {dialog}
      <Toast
        message={toast}
        onClose={() => {
          setToast(null);
          setDeleted(null);
        }}
        action={deleted?.done || (deleted && preview) ? { label: 'Undo', run: () => void undo(deleted.done) } : undefined}
      />
    </div>
  );
}
