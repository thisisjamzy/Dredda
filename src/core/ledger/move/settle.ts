// The move with nobody to ask (James, 1 January 2027: people only see a
// progress bar). What the old records leave open is settled here the way
// that changes no wallet's balance, and listed, so it can be put right later.
// Anything the proof does not accept still stops the move.

import { convert, UNACCOUNTED, type Converted } from './convert';
import { prove, type Proof } from './prove';
import type { MoveAnswers, MoveContext, OldRecords, Question } from './records';
import { dayFromDate } from '../days';

/** One thing that was settled, in words for the person. */
export interface Assumed {
  /** What the records say. */
  words: string;
  /** What was done. */
  did: string;
  /** The entry it is about, when it is about one. */
  entryId: string | null;
}

const LOAN = /^(loan received|borrowed|repayment)\s*:\s*/i;
const called = (description: string | null | undefined) => (description ?? '').replace(LOAN, '').trim().toLowerCase();

/** The wallet most likely to have paid: the one whose later count was short by the most, else the one that pays most often. */
function wallets(old: OldRecords, ids: string[]): Record<string, string> {
  const real = old.accounts.filter((a) => a.id !== UNACCOUNTED && !a.isSystemWallet);
  const home = old.accounts.find((a) => a.id === UNACCOUNTED)?.currency;
  const fit = real.filter((a) => !home || a.currency === home);
  const uses = new Map<string, number>();
  for (const t of old.transactions) if (t.direction === 'Outflow') uses.set(t.accountId, (uses.get(t.accountId) ?? 0) + 1);
  const often = [...(fit.length ? fit : real)].sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0))[0]?.id;
  const short = old.reconciliations.filter((r) => r.adjustments).map((r) => ({ day: dayFromDate(r.performedAt.toDate()), by: { ...r.adjustments! } }));
  const out: Record<string, string> = {};
  const asked = new Set(ids);
  for (const t of old.transactions.filter((x) => asked.has(x.id)).sort((a, b) => a.date.toMillis() - b.date.toMillis())) {
    const on = dayFromDate(t.date.toDate());
    const sign = t.direction === 'Outflow' ? -1 : 1;
    let best: { at: (typeof short)[number]; id: string; room: number } | null = null;
    for (const at of short) {
      if (at.day < on) continue;
      for (const w of fit) {
        const room = sign * (at.by[w.id] ?? 0);
        // Enough for all of it, found soonest. Checks are in the order they were made.
        if (room > 0.5 && (!best || Math.min(room, t.amount) > Math.min(best.room, t.amount))) best = { at, id: w.id, room };
      }
    }
    if (best) best.at.by[best.id] -= sign * Math.min(best.room, t.amount);
    const id = best?.id ?? often;
    if (id) out[t.id] = id;
  }
  return out;
}

/** Loans with no debt, repaid in full: the debt is made again, closed. One with money left is never brought back by guessing. */
function debts(old: OldRecords, questions: Question[]): NonNullable<MoveAnswers['rebuildDebts']> {
  const tx = new Map(old.transactions.map((t) => [t.id, t]));
  return questions.flatMap((q) => {
    if (q.kind !== 'borrowed_no_debt') return [];
    const loans = q.ids.map((id) => tx.get(id)).filter((t) => t !== undefined);
    const name = called(loans[0]?.description);
    if (!name) return [];
    const back = old.transactions.filter((t) => t.direction === 'Outflow' && !t.linkedDebtId && !t.excluded && /^repayment\s*:/i.test(t.description ?? '') && called(t.description) === name);
    const sum = (list: { amount: number }[]) => list.reduce((n, t) => n + t.amount, 0);
    const extra = Math.round((sum(back) - sum(loans)) * 100) / 100;
    if (extra < -0.5) return [];
    return [{ newId: `rebuilt:${loans[0].id}`, name: (loans[0].description ?? '').replace(LOAN, '').trim(), direction: 'owe' as const, moneyInEntryIds: loans.map((t) => t.id), repaymentEntryIds: back.map((t) => t.id), ...(extra > 0 ? { interest: extra } : {}) }];
  });
}

const LENT = /^(loan to|money lent( to)?|lent to)\b\s*:?\s*/i;
/** Money that was lent and recorded as spending: it comes back, so it is owed to the person, one debt for each name. */
function lending(old: OldRecords, questions: Question[]): NonNullable<MoveAnswers['moneyLent']> {
  const tx = new Map(old.transactions.map((t) => [t.id, t]));
  const by = new Map<string, NonNullable<MoveAnswers['moneyLent']>[number]>();
  for (const q of questions) {
    const t = q.kind === 'money_lent' ? tx.get(q.ids[0]) : undefined;
    if (!t) continue;
    const who = (t.description ?? '').replace(LENT, '').trim();
    const key = who.toLowerCase();
    const at = by.get(key) ?? { newId: `lent:${t.id}`, name: who ? `Loan to ${who}` : 'Money lent', lentEntryIds: [], open: true };
    at.lentEntryIds.push(t.id);
    by.set(key, at);
  }
  // What came back with the name on it.
  for (const t of old.transactions) {
    const name = /^paid back\s*:\s*(.+)$/i.exec(t.description ?? '')?.[1].trim().toLowerCase();
    const at = name && t.direction === 'Inflow' && !t.linkedDebtId ? by.get(name) : undefined;
    if (at) at.paidBackEntryIds = [...(at.paidBackEntryIds ?? []), t.id];
  }
  return [...by.values()];
}

export function settle(old: OldRecords, given: MoveAnswers, ctx: MoveContext, now: Date): { moved: Converted; proof: Proof; assumed: Assumed[] } {
  const base: MoveAnswers = { ...given, settle: true };
  const first = convert(old, base, ctx);
  const walletOf = wallets(old, first.questions.filter((q) => q.kind === 'wallet_unknown').map((q) => q.ids[0]));
  const safe: MoveAnswers = { ...base, walletOf: { ...walletOf, ...given.walletOf } };
  const rebuilt = debts(old, first.questions);
  const attempt = (answers: MoveAnswers) => {
    const moved = convert(old, answers, ctx);
    return { moved, proof: prove(old, moved, now) };
  };
  const lent = lending(old, first.questions);
  let made = rebuilt;
  let lentTo = lent;
  let r = null as ReturnType<typeof attempt> | null;
  if (rebuilt.length || lent.length) {
    try {
      r = attempt({ ...safe, rebuildDebts: [...(given.rebuildDebts ?? []), ...rebuilt], moneyLent: [...(given.moneyLent ?? []), ...lent] });
    } catch {
      r = null;
    }
    // Making a debt again is a nicety. It never stops a move that works without it.
    if (r?.proof.failures.length) r = null;
  }
  if (!r) {
    made = [];
    lentTo = [];
    r = attempt(safe);
  }
  const nameOf = new Map(r.moved.ledger.wallets.map((w) => [w.id, w.name]));
  const assumed: Assumed[] = [];
  for (const q of first.questions) if (q.kind === 'wallet_unknown' && walletOf[q.ids[0]]) assumed.push({ words: q.words.replace(/ Which wallet was it\?$/, ''), did: `Dredda put it on ${nameOf.get(walletOf[q.ids[0]])}. No balance changed.`, entryId: q.ids[0] });
  for (const d of made) assumed.push({ words: `"${d.name}" was borrowed and repaid, but its debt was gone.`, did: 'The debt is back, paid off.', entryId: null });
  for (const d of lentTo) assumed.push({ words: `"${d.name}" was saved as spending.`, did: 'It is in Debts now, as money owed to you, and not in your spending. If it was paid back or was a gift, say so there.', entryId: d.lentEntryIds[0] });
  // What is left is a matter of how things are named, not of money in a wallet. Only an entry that cannot be saved stops the move.
  r.moved.questions = r.moved.questions.map((q) => (q.kind === 'refused' ? q : { ...q, needed: false }));
  const entries = new Set(r.moved.ledger.entries.map((e) => e.id));
  for (const q of r.moved.questions) if (!q.needed) assumed.push({ words: q.words, did: q.unless, entryId: q.ids.find((id) => entries.has(id)) ?? null });
  return { ...r, assumed };
}
