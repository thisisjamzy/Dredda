'use client';

// The open ledger, for the whole app (ledger kit 4.8). It holds the one set
// of listeners; every page reads from it with useLedgerData().

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { bookOf, wrongBalances, type Book, type Category, type Ledger, type Role } from '@/src/core/ledger';
import { listenLedger, listenLedgerId, openStore, type LedgerNow, type LedgerStore } from '@/src/core/ledger/store';
import { getFirebaseFirestore } from '@/src/core/shared/config/firebaseClient';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';

export type LedgerState =
  /** `none`: the records have not moved to a ledger yet. `moving`: they are on their way. */
  | { status: 'loading' | 'none' | 'moving' | 'error' }
  | {
      status: 'ready';
      ledger: Ledger;
      role: Role;
      book: Book;
      categories: Category[];
      store: LedgerStore;
      /** Wallets whose balance is not what their entries add up to. Say so; never correct it in silence. */
      wrong: ReturnType<typeof wrongBalances>;
    };

const LedgerContext = createContext<LedgerState>({ status: 'loading' });

/** A save reaches the wallets and the entries a moment apart, so balances are compared once it is quiet. */
const QUIET_MS = 2000;

export function LedgerProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useFirebaseUser();
  const uid = user?.uid ?? null;
  const [open, setOpen] = useState<{ uid: string; id: string | null } | null>(null);
  const [data, setData] = useState<{ uid: string; now: LedgerNow } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [checked, setChecked] = useState<{ book: Book; wrong: ReturnType<typeof wrongBalances> } | null>(null);

  useEffect(() => {
    if (!uid) return;
    return listenLedgerId(getFirebaseFirestore(), uid, (id) => setOpen({ uid, id }), () => setFailed(uid));
  }, [uid]);

  const ledgerId = open && open.uid === uid ? open.id : undefined;
  useEffect(() => {
    if (!uid || !ledgerId) return;
    return listenLedger(getFirebaseFirestore(), ledgerId, (now) => {
      setData({ uid, now });
      setFailed(null);
    }, () => setFailed(uid));
  }, [uid, ledgerId]);

  const now = data && data.uid === uid && data.now.ledger.id === ledgerId ? data.now : null;
  const book = useMemo(() => (now ? bookOf(now) : null), [now]);
  const store = useMemo(() => (uid && ledgerId ? openStore({ db: getFirebaseFirestore(), ledgerId, uid }) : null), [uid, ledgerId]);

  useEffect(() => {
    if (!book) return;
    const t = setTimeout(() => setChecked({ book, wrong: wrongBalances(book) }), QUIET_MS);
    return () => clearTimeout(t);
  }, [book]);

  const wrong = checked?.wrong;
  const state = useMemo<LedgerState>(() => {
    if (loading || !uid) return { status: 'loading' };
    if (now && book && store) {
      if (now.ledger.status === 'moving') return { status: 'moving' };
      return { status: 'ready', ledger: now.ledger, role: now.ledger.members[uid]?.role ?? 'viewer', book, categories: now.categories, store, wrong: wrong ?? [] };
    }
    if (failed === uid) return { status: 'error' };
    return { status: ledgerId === null ? 'none' : 'loading' };
  }, [loading, uid, now, book, store, wrong, failed, ledgerId]);

  return <LedgerContext.Provider value={state}>{children}</LedgerContext.Provider>;
}

export const useLedgerData = (): LedgerState => useContext(LedgerContext);
