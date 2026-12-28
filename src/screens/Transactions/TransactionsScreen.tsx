'use client';

import { useCallback, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, BarChart3, CalendarDays, Check, List, ListChecks, MessageSquare, Pencil, Plus, Printer, Share, ShoppingBasket, Tag, Trash2, WalletCards, ArrowDownUp, TrendingUp, type LucideIcon } from 'lucide-react';
import { filterCount, newId, type ListQuery } from '@/src/core/shared/listQuery/engine';
import { useListQuery, useQueried } from '@/src/core/shared/listQuery/useListQuery';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { amount, byDay, dateWindow, fcfa, itemTotals, LEDGER_DEFAULTS, LEDGER_LIST_ID, ledgerFields, ledgerTotals, narrowKinds, undoItemFromEntry, useLedger, useLedgerLookups, useWalletWriter, type LedgerDay, type LedgerRow } from '@/src/entities/Money';
import { firstName } from '@/src/entities/Session';
import { AddFilter, FilterChips, SearchControl, SortControl, type FieldLook } from '@/src/features/SortAndFilter';
import { DeleteDialog } from '@/src/features/DeleteEntries';
import { ShareDialog, type ShareWhat } from '@/src/features/ShareEntries';
import { EntryDetails } from '@/src/widgets/EntryDetails';
import { LedgerFigures, type Figure } from '@/src/widgets/LedgerFigures';
import { LedgerList } from '@/src/widgets/LedgerList';
import { usePreview } from '@/src/shared/lib/usePreview';
import { Button, ButtonLink, IconButton, PressButton, PressLink, SidePanel, Toast } from '@/src/shared/ui';
import { ItemFromEntry, type ItemAdded } from './ItemFromEntry';
import styles from './Transactions.module.css';

const ICONS: Record<string, LucideIcon> = {
  method: WalletCards,
  bucket: ShoppingBasket,
  item: List,
  category: Tag,
  investment: TrendingUp,
  direction: ArrowDownUp,
  budget: Check,
  date: CalendarDays,
  amount: BarChart3,
  name: Pencil,
  note: MessageSquare,
};

/** One basket item's payments, from a link such as "See every Groceries payment". */
function itemQuery(bucketId: string, itemId: string): ListQuery {
  return {
    ...LEDGER_DEFAULTS,
    filters: [
      { id: newId('r'), kind: 'rule', field: 'bucket', op: 'any_of', value: [bucketId] },
      { id: newId('r'), kind: 'rule', field: 'item', op: 'any_of', value: [itemId] },
    ],
  };
}

/** One investment's entries, in a month when given (issue 11: "See July's transactions"). */
function investmentQuery(id: string, month: string | null): ListQuery {
  const rules: ListQuery['filters'] = [{ id: newId('r'), kind: 'rule', field: 'investment', op: 'any_of', value: [id] }];
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    const [y, m] = month.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    rules.push({ id: newId('r'), kind: 'rule', field: 'date', op: 'on_or_after', value: { date: `${month}-01` } });
    rules.push({ id: newId('r'), kind: 'rule', field: 'date', op: 'on_or_before', value: { date: `${month}-${String(last).padStart(2, '0')}` } });
  }
  return { ...LEDGER_DEFAULTS, filters: rules };
}

/** Transactions (design page 161984): every entry, sorted and filtered
 *  like Notion, as in Dreda; choose several to share, print or delete;
 *  open one for its details. `openId` comes from /transactions/[id]. */
export function TransactionsScreen({ openId }: { openId?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const owner = preview ? 'Ama' : firstName(user?.displayName ?? '');
  const [today] = useState(() => new Date());
  // The preview is the design's sample day.
  const now = useMemo(() => (preview ? new Date(2026, 11, 15, 10, 0) : today), [preview, today]);

  const bucketId = params.get('bucket');
  const itemId = params.get('item');
  const open = openId ?? params.get('open');
  const investmentId = params.get('investment');
  const monthAsked = params.get('month');
  const override = useMemo(() => (bucketId && itemId ? itemQuery(bucketId, itemId) : investmentId ? investmentQuery(investmentId, monthAsked) : null), [bucketId, itemId, investmentId, monthAsked]);

  const names = useLedgerLookups();
  const fields = useMemo(() => ledgerFields(names.lookups), [names.lookups]);
  const list = useListQuery({ listId: override ? `${LEDGER_LIST_ID}-item` : LEDGER_LIST_ID, fields, defaults: override ?? LEDGER_DEFAULTS, override });
  const ledger = useLedger(dateWindow(list.query, now), names.names);
  const query = useMemo(() => narrowKinds(list.query), [list.query]);
  const shown = useQueried(ledger.rows, fields, query);
  const showing = `Showing ${shown.length} of ${ledger.rows.length} ${ledger.rows.length === 1 ? 'transaction' : 'transactions'}`;

  const itemRule = list.query.filters.find((r) => r.field === 'item' && Array.isArray(r.value) && r.value.length === 1);
  const itemName = override && itemRule ? names.lookups.items.find((i) => i.id === (itemRule.value as string[])[0])?.name : undefined;
  const filtered = filterCount(list.query) > 0 || list.query.search !== '';
  // Grouped by day only when the person sorted by date; the built-in newest-first order is one flat list.
  const firstSort = list.query.sorts[0];
  const grouped = Boolean(firstSort && firstSort.field === 'date' && firstSort.id !== LEDGER_DEFAULTS.sorts[0].id);
  const days: LedgerDay[] = useMemo(() => (grouped ? byDay(shown) : [{ key: 'all', date: now, net: 0, rows: shown }]), [grouped, shown, now]);

  // Choosing several.
  const [choosing, setChoosing] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [sharing, setSharing] = useState<ShareWhat | null>(null);
  const [deleting, setDeleting] = useState(false);

  // New basket item from an entry (build brief C2): /transactions?newItem=1&from={id}.
  const fromEntry = params.get('newItem') === '1' ? params.get('from') : null;
  const [added, setAdded] = useState<ItemAdded | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const undoWriter = useWalletWriter();
  const closeFromEntry = () => router.replace(preview ? '/transactions?preview' : '/transactions', { scroll: false });
  const undoAdded = async () => {
    const was = added;
    setAdded(null);
    setToast(null);
    if (!was?.link) {
      if (was) setToast('Undone. The preview keeps nothing.');
      return;
    }
    const link = was.link;
    const { ok } = await undoWriter.run((uid, ctx) => undoItemFromEntry(uid, was.entryId, link, ctx));
    setToast(ok ? 'Undone. The item is gone and the entry is not planned again.' : (undoWriter.error ?? 'That could not be undone.'));
  };
  const toggle = useCallback((id: string) => setChosen((c) => (c.has(id) ? new Set([...c].filter((x) => x !== id)) : new Set([...c, id]))), []);
  const stopChoosing = () => {
    setChoosing(false);
    setChosen(new Set());
  };
  const chosenRows = shown.filter((r) => chosen.has(r.id));

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    const query = next.toString();
    router.push(`${openId ? '/transactions' : pathname}${query ? `?${query}` : ''}`, { scroll: false });
  };
  const openRow = (row: LedgerRow) => setParam('open', row.id);
  const closeDetails = () => setParam('open', null);

  const totals = ledgerTotals(shown);
  const item = itemTotals(shown);
  const figures: Figure[] = itemName
    ? [
        { label: 'Paid', value: item.paid },
        { label: 'Usually', value: item.usually },
        { label: 'Highest', value: item.highest, wideOnly: true },
        { label: 'Transactions', value: item.count, count: true },
      ]
    : [
        { label: 'Money in', value: totals.moneyIn },
        { label: 'Money out', value: totals.moneyOut },
        { label: 'Moved', value: totals.moved, wideOnly: true },
        { label: 'Transactions', value: totals.count, count: true },
      ];
  const loaded = `${ledger.rows.length}${ledger.capped ? '+' : ''}`;
  const count = filtered ? `${shown.length} of ${loaded} transactions` : `${loaded} transactions`;
  const look: FieldLook = {
    icons: ICONS,
    now,
    money: amount,
    hint: (fieldId, value) => {
      if (fieldId !== 'method') return undefined;
      const wallet = names.wallets.find((w) => w.id === value);
      return wallet ? `${fcfa(wallet.balance)}${wallet.blocked ? ', blocked' : ''}` : undefined;
    },
  };
  const clear = () => {
    if (override) return router.push('/transactions');
    list.clearFilters();
  };
  const loading = names.loading || ledger.loading || (!list.ready && !preview);

  return (
    <div className={`container ${styles.page}`}>
      <header className={styles.header}>
        <div className={styles.titleRow}>
          <PressLink href="/home" className={styles.back} aria-label="Back to Home">
            <ArrowLeft size={20} aria-hidden />
          </PressLink>
          <div className={styles.titles}>
            <h1 className={styles.h1}>{itemName ?? 'Transactions'}</h1>
            <p className={styles.count}>{loading ? 'Loading...' : count}</p>
          </div>
          {choosing ? (
            <div className={styles.tools}>
              <span className={`${styles.chosenCount} ${styles.wideItem}`} aria-live="polite">
                {chosen.size} selected
              </span>
              <PressButton className={`${styles.textButton} ${styles.wideItem}`} onClick={() => setChosen(new Set(shown.map((r) => r.id)))}>
                Select all {shown.length}
              </PressButton>
              <span className={styles.wide}>
                <IconButton icon={Share} label="Share chosen" disabled={chosen.size === 0} onClick={() => setSharing({ kind: 'chosen', rows: chosenRows })} />
              </span>
              <span className={styles.wide}>
                <IconButton icon={Printer} label="Print chosen" disabled={chosen.size === 0} onClick={() => setSharing({ kind: 'chosen', rows: chosenRows })} />
              </span>
              <span className={styles.wide}>
                <IconButton icon={Trash2} label="Delete chosen" tone="tonal" className={styles.dark} disabled={chosen.size === 0} onClick={() => setDeleting(true)} />
              </span>
              <PressButton className={`${styles.textButton} ${styles.wideItem}`} onClick={stopChoosing}>
                Done
              </PressButton>
              <span className={styles.phone}>
                <IconButton icon={Plus} label="Add entry" tone="accent" onClick={() => router.push('/new')} />
              </span>
            </div>
          ) : (
            <div className={styles.tools}>
              {filtered && (
                <PressButton className={`${styles.clear} ${styles.wideItem}`} onClick={clear}>
                  Clear
                </PressButton>
              )}
              <span className={styles.wide}>
                <SearchControl list={list} />
              </span>
              <AddFilter list={list} look={look} as="icon" showing={showing} />
              <SortControl list={list} as="icon" />
              <span className={styles.phone}>
                <SearchControl list={list} />
              </span>
              <span className={styles.wide}>
                <IconButton icon={ListChecks} label="Select" onClick={() => setChoosing(true)} />
              </span>
              <span className={styles.wide}>
                <IconButton icon={Printer} label="Print or share" onClick={() => setSharing({ kind: 'period', rows: ledger.rows, wallets: names.wallets })} />
              </span>
              <IconButton icon={Plus} label="Add entry" tone="accent" onClick={() => router.push('/new')} />
            </div>
          )}
        </div>
        {choosing && (
          <div className={`${styles.phoneChoosing} ${styles.phone}`}>
            <span className={styles.chosenCount} aria-live="polite">
              {chosen.size} selected
            </span>
            <PressButton className={styles.pillButton} onClick={() => setChosen(new Set(shown.map((r) => r.id)))}>
              Select all {shown.length}
            </PressButton>
            <PressButton className={styles.textButton} onClick={stopChoosing}>
              Done
            </PressButton>
          </div>
        )}
        <div className={styles.chips}>
          <SortControl list={list} />
          <FilterChips list={list} look={look} showing={showing} />
          <AddFilter list={list} look={look} showing={showing} />
        </div>
      </header>

      <div className={styles.figures}>
        <LedgerFigures figures={figures} />
      </div>

      <div className={styles.listArea}>
        {loading ? (
          <div className={styles.loading} role="status">
            <span className={styles.skeleton} />
            <span className={styles.skeleton} />
            <span className={styles.skeleton} />
            <span className="visually-hidden">Loading your transactions</span>
          </div>
        ) : ledger.error ? (
          <p className={styles.empty} role="alert">
            Your transactions could not be loaded. Check your connection and try again.
          </p>
        ) : shown.length === 0 ? (
          <div className={styles.empty}>
            {filtered ? (
              <>
                <p className={styles.emptyTitle}>Nothing matches these filters</p>
                <Button variant="secondary" block={false} onClick={clear}>
                  Clear filters
                </Button>
              </>
            ) : (
              <>
                <p className={styles.emptyTitle}>No transactions yet</p>
                <p className={styles.muted}>Every expense, income, saving and move between wallets shows here once you add it.</p>
                <ButtonLink href="/new" block={false}>
                  Add entry
                </ButtonLink>
              </>
            )}
          </div>
        ) : (
          <LedgerList
            days={days}
            grouped={grouped}
            withDate={!grouped}
            carded
            now={now}
            choosing={choosing}
            chosen={chosen}
            onToggle={toggle}
            onOpen={openRow}
            onLongPress={(row) => {
              setChoosing(true);
              setChosen(new Set([row.id]));
            }}
          />
        )}
        {ledger.capped && !loading && <p className={styles.capped}>Showing the newest {ledger.rows.length}. Filter by date to see older ones.</p>}
      </div>

      {choosing && (
        <div className={`${styles.actionBar} ${styles.phone}`}>
          <Button variant="outline" disabled={chosen.size === 0} onClick={() => setSharing({ kind: 'chosen', rows: chosenRows })}>
            <Share size={18} aria-hidden />
            Share
          </Button>
          <Button variant="outline" disabled={chosen.size === 0} onClick={() => setSharing({ kind: 'chosen', rows: chosenRows })}>
            <Printer size={18} aria-hidden />
            Print
          </Button>
          <Button disabled={chosen.size === 0} onClick={() => setDeleting(true)}>
            <Trash2 size={18} aria-hidden />
            Delete
          </Button>
        </div>
      )}

      {sharing && <ShareDialog what={sharing} owner={owner} now={now} open onClose={() => setSharing(null)} />}
      <DeleteDialog
        rows={chosenRows}
        open={deleting && chosenRows.length > 0}
        onClose={() => setDeleting(false)}
        onDeleted={() => {
          setDeleting(false);
          stopChoosing();
        }}
      />
      {fromEntry && preview !== null && (
        <ItemFromEntry
          key={fromEntry}
          entryId={fromEntry}
          preview={preview}
          names={names.names}
          onClose={closeFromEntry}
          onAdded={(a) => {
            setAdded(a);
            setToast(a.message);
            closeFromEntry();
          }}
        />
      )}
      <Toast message={toast} onClose={() => setToast(null)} action={added && toast === added.message ? { label: 'Undo', run: undoAdded } : undefined} />
      <SidePanel open={Boolean(open)} onClose={closeDetails} title="Transaction" header={false}>
        {open && <EntryDetails id={open} names={names.names} owner={owner} now={now} onClose={closeDetails} onDeleted={closeDetails} />}
      </SidePanel>
    </div>
  );
}
