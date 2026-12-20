// A deleted wallet's undo, handed from its page to the Wallets list, which
// shows "deleted" with Undo after the move. Kept in memory only: a reload
// drops it, as a toast would go anyway.

import type { DeleteDone } from '../api/walletWrites';

let last: { name: string; done: DeleteDone | null } | null = null;

export function handOverDelete(name: string, done: DeleteDone | null) {
  last = { name, done };
}

export function takeDelete(): { name: string; done: DeleteDone | null } | null {
  const was = last;
  last = null;
  return was;
}
