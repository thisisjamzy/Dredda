// The design's balance checks (Settings, sections 2 and 7), for the
// development preview only. The first is the check the MTN wallet page shows.

import type { StoredCheck } from '../model/balanceChecks';

const at = (m: number, d: number) => new Date(2026, m - 1, d, 9, 30);
const check = (id: string, performedAt: Date, ledger: Record<string, number>, change: Record<string, number>): StoredCheck => ({
  id,
  performedAt,
  ledgerBalancesAtTime: ledger,
  reportedBalances: Object.fromEntries(Object.entries(ledger).map(([k, v]) => [k, v + change[k]])),
  adjustments: change,
});

export const SAMPLE_STORED_CHECKS: StoredCheck[] = [
  check('dec', at(12, 15), { mtn: 51500, cash: 40000, everyday: 330000 }, { mtn: -6500, cash: -5000, everyday: 2000 }),
  check('nov', at(11, 20), { cash: 38000, rainy: 180000 }, { cash: -5000, rainy: -3000 }),
  check('oct', at(10, 18), { cash: 52000, everyday: 280000 }, { cash: -15000, everyday: 10000 }),
  check('sep', at(9, 15), { mtn: 25000, rainy: 170000 }, { mtn: -6000, rainy: -8000 }),
];
