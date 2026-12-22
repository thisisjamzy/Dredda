// The design's investments (Ama, Tuesday 15 December 2026), for the
// development preview only (?preview on a page, never in production).

import { dayKeyOf } from '../model/basketForm';
import { dayOfReturn, type Every, type InvestmentEntry, type InvestmentSource } from '../model/investments';

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d);
const entry = (id: string, part: InvestmentEntry['part'], date: Date, amount: number, walletId: string): InvestmentEntry => ({ id, part, date, amount, walletId, note: '', due: part === 'return' ? dayKeyOf(date) : null });
const returns = (id: string, first: Date, every: Every, n: number, amount: number, walletId: string) => Array.from({ length: n }, (_, i) => entry(`${id}-${i + 1}`, 'return', dayOfReturn(first, every, i), amount, walletId));

const base = { notes: '', endDate: null, capitalBackOn: null, opening: null, missed: [], closed: null };

export const SAMPLE_INVESTMENTS: InvestmentSource[] = [
  {
    ...base,
    id: 'poultry',
    name: 'Poultry farm',
    runBy: 'Brother Paul',
    notes: 'Layers, 400 birds in Buea',
    startDate: at(2026, 6, 1),
    plan: { mode: 'fixed', value: 25000, every: 'month', first: at(2026, 7, 1), from: at(2026, 6, 1), walletId: 'everyday' },
    entries: [{ ...entry('p-in', 'put_in', at(2026, 6, 1), 300000, 'everyday'), paid: { item: null, incomeId: 'pay', said: false } }, ...returns('p', at(2026, 7, 1), 'month', 6, 25000, 'everyday'), entry('p-more', 'reinvested', at(2026, 11, 2), 50000, 'everyday')],
  },
  {
    ...base,
    id: 'taxi',
    name: 'Motorbike taxi',
    runBy: 'Joseph',
    notes: 'Bike for town rides',
    startDate: at(2026, 9, 7),
    plan: { mode: 'fixed', value: 12000, every: 'week', first: at(2026, 9, 14), from: at(2026, 9, 7), walletId: 'mtn' },
    entries: [{ ...entry('t-in', 'put_in', at(2026, 9, 7), 300000, 'everyday'), paid: { item: null, incomeId: 'takings', said: false } }, { ...entry('t-in-2', 'put_in', at(2026, 9, 7), 150000, 'everyday'), paid: { item: null, incomeId: null, said: true } }, ...returns('t', at(2026, 9, 14), 'week', 13, 12000, 'mtn')],
  },
  {
    ...base,
    id: 'bond',
    name: 'Treasury bond',
    runBy: 'BEAC',
    notes: '3-year bond, through my bank',
    startDate: at(2026, 1, 15),
    endDate: at(2029, 1, 15),
    capitalBackOn: at(2029, 1, 15),
    opening: { putIn: 500000, returned: 0, walletId: 'everyday' },
    plan: { mode: 'percent', value: 6, every: 'year', first: at(2027, 1, 15), from: at(2026, 1, 15), walletId: 'everyday' },
    entries: [],
  },
  {
    ...base,
    id: 'stall',
    name: 'Market stall',
    runBy: 'Mama Ngozi',
    startDate: at(2026, 2, 2),
    plan: { mode: 'fixed', value: 10000, every: 'month', first: at(2026, 3, 2), from: at(2026, 2, 2), walletId: 'cash' },
    closed: { way: 'out', date: at(2026, 7, 6) },
    entries: [entry('s-in', 'put_in', at(2026, 2, 2), 60000, 'cash'), ...returns('s', at(2026, 3, 2), 'month', 4, 10000, 'cash'), entry('s-out', 'closing', at(2026, 7, 6), 35000, 'cash')],
  },
];

/** Returns still in each sample wallet, as the handover says. The sample's
 *  wallet histories are the design's and do not list them one by one. */
export const SAMPLE_HELD: Record<string, [string, number][]> = { everyday: [['poultry', 100000]], mtn: [['taxi', 25000]] };
