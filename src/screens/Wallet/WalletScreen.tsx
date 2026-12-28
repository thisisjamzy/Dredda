'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, BarChart3, CalendarDays, Check, Eye, EyeOff, List, Lock, MessageSquare, Pencil, Plus, ShoppingBasket, Tag, ArrowDownUp, type LucideIcon } from 'lucide-react';
import { filterCount } from '@/src/core/shared/listQuery/engine';
import { useListQuery, useQueried } from '@/src/core/shared/listQuery/useListQuery';
import {
  amount,
  asSeenFrom,
  balancesAfter,
  cashFlow,
  countsAsSavings,
  coverOf,
  handOverDelete,
  howYouUse,
  latestCheck,
  LEDGER_DEFAULTS,
  ledgerFields,
  paysFor,
  patternOf,
  plannedSplit,
  spendableIn,
  useHeldReturns,
  useHiddenAmounts,
  useInvestments,
  investmentView,
  walletParts,
  useLedgerLookups,
  useWalletActivity,
  useWallets,
  WalletCard,
  type FlowPeriod,
  type LedgerRow,
  type WalletView,
} from '@/src/entities/Money';
import { AddFilter, FilterChips, type FieldLook } from '@/src/features/SortAndFilter';
import { BlockWalletDialog } from '@/src/features/BlockWallet';
import { EditWalletDialog } from '@/src/features/EditWallet';
import { DeleteWalletDialog } from '@/src/features/DeleteWallet';
import { BalanceCheck, CashFlowChart, PlannedOrNot, UpcomingCover, UseFigures, WhatIsInIt, WhatItPays } from '@/src/widgets/WalletDetail';
import { ReinvestDialog } from '@/src/features/Investments';
import { useDone } from '@/src/entities/Money';
import { LedgerList } from '@/src/widgets/LedgerList';
import { usePreview } from '@/src/shared/lib/usePreview';
import { IconButton, PressButton, PressLink, Switch, Toast } from '@/src/shared/ui';
import styles from './Wallet.module.css';

const ICONS: Record<string, LucideIcon> = {
  bucket: ShoppingBasket,
  item: List,
  category: Tag,
  direction: ArrowDownUp,
  budget: Check,
  date: CalendarDays,
  amount: BarChart3,
  name: Pencil,
  note: MessageSquare,
};
const NO_CHOICE = new Set<string>();
const noop = () => {};

/** "Mobile Money, used for bills" */
function describe(w: WalletView): string {
  return w.use ? `${w.type}, used for ${w.use.charAt(0).toLowerCase()}${w.use.slice(1)}` : w.type;
}

/** One wallet (design page 90996, sections 2, 4 to 8): its card and block,
 *  what it must still pay this month, its cash flow, how it is used, the
 *  latest balance check, and its history with what was left after each entry. */
export function WalletScreen({ id }: { id: string }) {
  const router = useRouter();
  const preview = usePreview();
  const data = useWallets();
  const { now, loading } = data;
  const names = useLedgerLookups();
  const activity = useWalletActivity(id, names.names, data.items);
  const [hidden, setHidden] = useHiddenAmounts();
  const [period, setPeriod] = useState<FlowPeriod>('month');
  const [dialog, setDialog] = useState<'edit' | 'block' | 'delete' | 'reinvest' | null>(null);
  const held = useHeldReturns(id);
  const invest = useInvestments();
  const done = useDone();
  const [toast, setToast] = useState<string | null>(null);
  // The preview writes nothing, so it keeps its changes on screen here.
  const [patch, setPatch] = useState<Partial<WalletView>>({});

  const wallet = useMemo(() => {
    const found = data.wallets.find((w) => w.id === id);
    return found ? { ...found, ...patch } : null;
  }, [data.wallets, id, patch]);
  const wallets = useMemo(() => data.wallets.map((w) => (w.id === id && wallet ? wallet : w)), [data.wallets, id, wallet]);

  const fields = useMemo(() => ledgerFields(names.lookups).filter((f) => f.id !== 'method'), [names.lookups]);
  const list = useListQuery({ listId: 'wallet-history', fields, defaults: LEDGER_DEFAULTS });
  const seen = useMemo(() => asSeenFrom(activity.rows, id), [activity.rows, id]);
  const shown = useQueried(seen, fields, list.query);
  const filtered = filterCount(list.query) > 0 || list.query.search.trim() !== '';

  if (!wallet) {
    return (
      <div className={`container ${styles.page}`}>
        <PressLink href="/wallets" className={styles.back} aria-label="Back to Wallets">
          <ArrowLeft size={20} aria-hidden />
        </PressLink>
        {loading || preview === null ? (
          <div className={styles.skeleton} aria-label="Loading the wallet" />
        ) : (
          <div className={styles.gone}>
            <h1 className={styles.h1}>Wallet not found</h1>
            <p className={styles.muted}>It may have been deleted. Your other wallets are on the Wallets page.</p>
            <PressLink href="/wallets" className={styles.textLink}>
              See all wallets
            </PressLink>
          </div>
        )}
      </div>
    );
  }

  // Returns still here, from investments that are still open.
  const known = new Map(invest.investments.map((i) => [i.id, i]));
  const parts = walletParts({ balance: wallet.balance, locked: wallet.locked, savings: countsAsSavings(wallet) }, held.held, (x) => known.has(x));
  const backHere = invest.investments.filter((i) => !i.closed && (held.held.get(i.id) ?? 0) > 0.5).map((i) => investmentView(i, invest.now));
  const nameOf = (x: string) => known.get(x)?.name ?? 'Investment';
  const showParts = parts.some((p) => p.kind === 'returns');
  const partsOf = (where: string) => (showParts ? <WhatIsInIt where={where} balance={wallet.balance} parts={parts} nameOf={nameOf} onReinvest={backHere.length && !wallet.frozen ? () => setDialog('reinvest') : null} /> : null);
  const spendable = spendableIn(wallet);
  const cover = coverOf(spendable, activity.payments);
  const savings = countsAsSavings(wallet);
  const moveFrom = wallets.filter((w) => w.id !== id && !countsAsSavings(w)).sort((a, b) => spendableIn(b) - spendableIn(a))[0]?.id ?? null;
  const flow = cashFlow(activity.rows, id, period, now, wallet.createdAt);
  const left = balancesAfter(activity.rows, id, wallet.balance);
  const stored = data.accounts.find((a) => a.id === id);
  const look: FieldLook = { icons: ICONS, now, money: amount };
  const openRow = (row: LedgerRow) => router.push(`/transactions/${encodeURIComponent(row.id)}`);

  return (
    <div className={`container ${styles.page}`}>
      <div className={styles.layout}>
        {/* Back, the name and the tools on one row (James, 27 December 2026). */}
        <header className={styles.header}>
          <PressLink href="/wallets" className={styles.back} aria-label="Back to Wallets">
            <ArrowLeft size={20} aria-hidden />
          </PressLink>
          <div className={styles.titles}>
            <h1 className={styles.h1}>{wallet.name}</h1>
            <p className={styles.meta}>
              <span className={`${styles.pill} ${savings ? styles.pillBlocked : ''}`}>{savings ? 'Blocked' : 'Spendable'}</span>
              {describe(wallet)}
            </p>
          </div>
          <div className={styles.tools}>
            <IconButton icon={hidden ? Eye : EyeOff} label={hidden ? 'Show amounts' : 'Hide amounts'} tone="tonal" onClick={() => setHidden(!hidden)} />
            <IconButton icon={Plus} label="Add an entry from this wallet" tone="accent" onClick={() => router.push(`/new?wallet=${id}`)} />
            <IconButton icon={Pencil} label="Edit wallet" tone="tonal" onClick={() => setDialog('edit')} />
          </div>
        </header>

        <div className={styles.cardArea}>
          <div className={styles.card}>
            <WalletCard id={wallet.id} name={wallet.name} type={wallet.type} balance={wallet.balance} tone={wallet.tone} colour={wallet.colour} pattern={patternOf(wallet)} size="lg" />
          </div>
          {showParts && <div className={styles.partsSmall}>{partsOf('small')}</div>}
          {wallet.type === 'Savings Account' ? (
            <p className={styles.muted}>A savings account always counts as savings, so it is never spendable.</p>
          ) : (
            <div className={styles.block}>
              <Switch
                checked={wallet.blocked}
                onChange={() => setDialog('block')}
                label={
                  <span className={styles.blockLabel}>
                    <Lock size={18} aria-hidden className={styles.lockIcon} />
                    Block this money
                  </span>
                }
              />
              <p className={styles.muted}>{wallet.blocked ? 'It counts as savings. Unblock it to spend it again.' : 'Keep it as savings. You cannot spend it until you unblock it.'}</p>
            </div>
          )}
        </div>

        <div className={styles.sideStats}>
          {showParts && <div className={styles.partsWide}>{partsOf('wide')}</div>}
          <PlannedOrNot split={plannedSplit(activity.rows, now)} />
          <WhatItPays rows={paysFor(activity.rows, now)} />
        </div>

        <div className={styles.main}>
          <UpcomingCover walletId={id} inIt={wallet.balance} spendable={spendable} cover={cover} payments={activity.payments} moveFrom={moveFrom} />
          <CashFlowChart flow={flow} onPeriod={setPeriod} />
          <UseFigures use={howYouUse(activity.rows, now, wallet.createdAt)} />
          <BalanceCheck check={latestCheck(activity.checks, activity.rows, id, wallet.balance)} />
        </div>
      </div>

      <section className={styles.history} aria-labelledby="history-title">
        <div className={styles.historyHead}>
          <h2 id="history-title" className={styles.h2}>
            History
          </h2>
          <AddFilter list={list} look={look} as="icon" />
        </div>
        {filtered && (
          <div className={styles.chips}>
            <FilterChips list={list} look={look} />
            <PressButton className={styles.clear} onClick={list.clearFilters}>
              Clear
            </PressButton>
          </div>
        )}
        {activity.error ? (
          <p className={styles.muted}>The history did not load. Check your connection and open the wallet again.</p>
        ) : shown.length === 0 ? (
          <p className={styles.muted}>{activity.loading ? 'Loading...' : filtered ? 'Nothing matches these filters.' : 'No entries yet. Income, expenses and moves from this wallet show here.'}</p>
        ) : (
          <LedgerList
            days={[{ key: 'all', date: now, net: 0, rows: shown }]}
            grouped={false}
            now={now}
            choosing={false}
            chosen={NO_CHOICE}
            onToggle={noop}
            onOpen={openRow}
            onLongPress={noop}
            left={left}
            withDate
          />
        )}
        {activity.capped && <p className={styles.muted}>Showing the newest entries. Older ones are on the Transactions page.</p>}
      </section>

      <EditWalletDialog
        open={dialog === 'edit'}
        onClose={() => setDialog(null)}
        wallet={wallet}
        wallets={wallets}
        onSaved={() => {
          setDialog(null);
          setToast('Changes saved');
        }}
        onDelete={() => setDialog('delete')}
      />
      <BlockWalletDialog
        open={dialog === 'block'}
        onClose={() => setDialog(null)}
        wallet={wallet}
        wallets={wallets}
        cover={cover}
        onDone={(blocked) => {
          if (preview) setPatch((p) => ({ ...p, blocked }));
          setDialog(null);
          setToast(blocked ? `${wallet.name} is blocked as savings` : `${wallet.name} is spendable again`);
        }}
      />
      <DeleteWalletDialog
        open={dialog === 'delete'}
        onClose={() => setDialog(null)}
        wallet={wallet}
        wallets={wallets}
        payments={activity.payments}
        stored={stored ? { currentBalance: stored.currentBalance, lockedAmount: stored.lockedAmount ?? 0, frozen: stored.frozen ?? false } : null}
        onDeleted={(done) => {
          handOverDelete(wallet.name, done);
          router.push(preview ? '/wallets?preview' : '/wallets');
        }}
      />
      {dialog === 'reinvest' && backHere.length > 0 && <ReinvestDialog onClose={() => setDialog(null)} now={now} investments={backHere} walletId={id} wallets={invest.wallets} onDone={done.done} />}
      {done.toast}
      <Toast message={toast} onClose={() => setToast(null)} />
    </div>
  );
}
