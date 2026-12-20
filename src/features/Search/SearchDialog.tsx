'use client';

import { useRouter } from 'next/navigation';
import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { ArrowDownLeft, ArrowLeft, ArrowLeftRight, ArrowUpRight, CalendarDays, PiggyBank, Plus, Search, ShoppingBasket, Wallet, type LucideIcon } from 'lucide-react';
import { useBaskets, useLedger, useLedgerLookups, usePayments, Words } from '@/src/entities/Money';
import { rememberSearch, useRecentSearches } from '@/src/entities/Session';
import { Dialog, PressButton } from '@/src/shared/ui';
import { searchHits, type Hit, type HitGroup, type HitIcon, type SearchPage } from './model';
import styles from './Search.module.css';

export type SearchLink = SearchPage & { icon: LucideIcon };

const ICONS: Record<HitIcon, LucideIcon> = { recent: Search, page: Search, wallet: Wallet, out: ArrowUpRight, in: ArrowDownLeft, move: ArrowLeftRight, save: PiggyBank, basket: ShoppingBasket, new: Plus, pay: CalendarDays };
const FIRST_PAGES = ['/wallets', '/baskets', '/forecast', '/settings'];

type Props = { open: boolean; onClose: () => void; pages: SearchLink[]; keys: string };

/** Search, from the navigation or Ctrl K: near the top of the screen, or a whole page on phones. */
export function SearchDialog({ open, onClose, pages, keys }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title="Search" header={false} phone="page" top>
      <SearchBody onClose={onClose} pages={pages} keys={keys} />
    </Dialog>
  );
}

/** Mounted only while Search is open, so the money is read then. */
function SearchBody({ onClose, pages, keys }: Omit<Props, 'open'>) {
  const router = useRouter();
  const id = useId();
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const recent = useRecentSearches();
  const look = useLedgerLookups();
  const ledger = useLedger(null, look.names);
  const baskets = useBaskets();
  const pay = usePayments(null);
  const loading = look.loading || ledger.loading || baskets.loading || pay.loading;
  const asked = text.trim();

  const groups = useMemo((): HitGroup[] => {
    if (asked) return searchHits(asked, { rows: ledger.rows, plans: baskets.plans, payments: pay.payments, wallets: look.lookups.wallets, pages, month: pay.month });
    return [
      { label: 'Recent', hits: recent.map((name): Hit => ({ key: `recent-${name}`, icon: 'recent', title: name, href: '' })) },
      { label: 'Go to', hits: FIRST_PAGES.flatMap((href) => pages.filter((p) => p.href === href)).map((p): Hit => ({ key: p.href, icon: 'page', title: p.label, href: p.href })) },
      {
        label: 'Actions',
        hits: [
          { key: 'new', icon: 'new' as const, title: 'New transaction', end: 'N', href: '/new' },
          { key: 'check', icon: 'wallet' as const, title: 'Reconcile wallets', href: '/settings/balance-check' },
        ],
      },
    ].filter((g) => g.hits.length > 0);
  }, [asked, ledger.rows, baskets.plans, pay.payments, pay.month, look.lookups.wallets, pages, recent]);

  const hits = groups.flatMap((g) => g.hits);
  const chosen = hits[Math.min(at, hits.length - 1)];
  const optionId = (h: Hit) => `${id}-${hits.indexOf(h)}`;

  const type = (value: string) => {
    setText(value);
    setAt(0);
  };
  const pick = (h: Hit) => {
    if (h.icon === 'recent') {
      type(h.title);
      document.getElementById(`${id}-box`)?.focus();
      return;
    }
    if (asked && h.icon !== 'new' && h.icon !== 'pay') rememberSearch(h.title);
    onClose();
    router.push(h.href);
  };
  const onKey = (e: KeyboardEvent) => {
    if (!hits.length || e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = (Math.min(at, hits.length - 1) + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
      setAt(next);
      document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
    }
    if (e.key === 'Enter' && chosen) {
      e.preventDefault();
      pick(chosen);
    }
  };

  return (
    <>
      <div className={styles.phoneHead}>
        <PressButton className={styles.back} aria-label="Close Search" onClick={onClose}>
          <ArrowLeft size={20} aria-hidden />
        </PressButton>
        <h2 className={styles.title}>Search</h2>
      </div>
      <div className={styles.box}>
        <Search size={18} aria-hidden className={styles.boxIcon} />
        <input
          id={`${id}-box`}
          data-autofocus
          className={styles.input}
          type="text"
          inputMode="search"
          enterKeyHint="go"
          placeholder="Search Dredda"
          aria-label="Search Dredda"
          role="combobox"
          aria-expanded={hits.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={chosen ? optionId(chosen) : undefined}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={text}
          onChange={(e) => type(e.target.value)}
          onKeyDown={onKey}
        />
        <PressButton className={styles.esc} aria-label="Close Search" onClick={onClose}>
          esc
        </PressButton>
      </div>
      <div id={`${id}-list`} role="listbox" aria-label="Results" className={styles.list}>
        {groups.map((g) => (
          <div key={g.label} role="group" aria-label={g.label}>
            <p className={styles.group} aria-hidden>
              {g.label}
            </p>
            {g.hits.map((h) => {
              const Icon = (h.icon === 'page' && pages.find((p) => p.href === h.href)?.icon) || ICONS[h.icon];
              return (
                <button key={h.key} id={optionId(h)} type="button" role="option" tabIndex={-1} aria-selected={h === chosen} className={styles.hit} onPointerMove={() => setAt(hits.indexOf(h))} onClick={() => pick(h)}>
                  <Icon size={18} aria-hidden className={styles.icon} />
                  <span className={styles.words}>
                    <span>{h.title}</span>
                    {h.note && <span className={styles.note}>{h.note}</span>}
                  </span>
                  {h.end && (
                    <span className={h.end === 'N' ? `${styles.end} ${styles.keyOnly}` : styles.end}>
                      <Words text={h.end} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {asked && (
        <p className={hits.length && !loading ? 'visually-hidden' : styles.none} role="status">
          {loading ? 'Looking through your money...' : hits.length ? `${hits.length} found` : `Nothing found for "${asked}".${ledger.capped ? ' Search looks through your newest 300 transactions.' : ''}`}
        </p>
      )}
      <div className={styles.foot} aria-hidden>
        <span>
          <kbd>↑ ↓</kbd> to move
        </span>
        <span>
          <kbd>Enter</kbd> to open
        </span>
        <span>
          <kbd>{keys}</kbd> from anywhere
        </span>
      </div>
    </>
  );
}
