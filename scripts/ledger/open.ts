// Opens a signed-in person's ledger the way LedgerProvider does, so a
// script can use the app's own saves.
import { bookOf, dayFromDate } from '@/src/core/ledger';
import { setOpenLedger } from '@/src/core/ledger/client/current';
import { listenLedger, ledgersOf, openStore } from '@/src/core/ledger/store';
import { pageRecords } from '@/src/core/ledger/view/records';
import { getFirebaseFirestore } from '@/src/core/shared/config/firebaseClient';

/** Returns how to stop. */
export async function openFor(uid: string): Promise<() => void> {
  const db = getFirebaseFirestore();
  const mine = (await ledgersOf(db, uid)).find((l) => l.status === 'active');
  if (!mine) throw new Error('This account has no ledger. Open it in the app once.');
  const store = openStore({ db, ledgerId: mine.id, uid });
  return new Promise((ready, fail) => {
    const stop = listenLedger(db, mine.id, (now) => {
      setOpenLedger({ store, book: bookOf(now), uid, ledger: now.ledger, categories: now.categories, records: pageRecords(now, { uid, today: dayFromDate(new Date()) }), db });
      ready(stop);
    }, fail);
  });
}
