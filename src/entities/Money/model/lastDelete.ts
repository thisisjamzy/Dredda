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

// The same for a deleted basket: its id brings it back (null in the preview).
let lastBasket: { name: string; id: string | null; archived?: boolean } | null = null;

/** `archived`: kept with what was recorded, and Undo brings it back; otherwise gone for good. */
export function handOverBasketDelete(name: string, id: string | null, archived = true) {
  lastBasket = { name, id: archived ? id : null, archived };
}

export function takeBasketDelete(): { name: string; id: string | null; archived?: boolean } | null {
  const was = lastBasket;
  lastBasket = null;
  return was;
}

// What was done on a debt's page (closed, deleted), said on the Debts list.
export interface DebtMessage {
  message: string;
  undo?: (uid: string) => Promise<void>;
}
let lastDebt: DebtMessage | null = null;

export function handOverDebtMessage(done: DebtMessage) {
  lastDebt = done;
}

export function takeDebtMessage(): DebtMessage | null {
  const was = lastDebt;
  lastDebt = null;
  return was;
}
