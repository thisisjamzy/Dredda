// The design's import (Settings, section 3) for the development preview and
// the tests: MTN's December statement, 42 rows, of which 3 are already in
// Dredda by ID and 3 match entries with no ID (Airtime, Eating out, Phone data).

import type { ExistingEntry } from '../model/csvImport';

const NAMES = ['Taxi', 'Bread', 'Airtime', 'Market', 'Fuel', 'Lunch', 'Water bill', 'Pharmacy'];

export function sampleStatement(): string {
  const lines = ['Txn ID,Date,Details,Debit,Credit,Account'];
  const row = (id: string, day: number, time: string, name: string, debit: string, credit: string) =>
    lines.push(`${id},${String(day).padStart(2, '0')}/12/2026 ${time},${name},${debit},${credit},MTN Mobile Money`);
  row('MP261214.1205', 14, '12:05', 'Airtime', '2000', '');
  row('MP261213.1315', 13, '13:15', 'Eating out', '8000', '');
  row('MP261209.1905', 9, '19:05', 'Phone data', '3000', '');
  row('MP261201.0800', 1, '08:00', 'Salary top-up', '', '25000');
  row('MP261205.1000', 5, '10:00', 'From Paul', '', '15000');
  // Already imported before.
  row('MP261202.0930', 2, '09:30', 'Taxi', '1500', '');
  row('MP261203.1200', 3, '12:00', 'Bread', '500', '');
  row('MP261204.1700', 4, '17:00', 'Market', '6500', '');
  for (let i = 0; lines.length < 43; i++) {
    const day = 1 + (i % 14);
    row(`MP2612${String(day).padStart(2, '0')}.${String(1100 + i).padStart(4, '0')}`, day, `${String(7 + (i % 12)).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}`, NAMES[i % NAMES.length], String(500 + ((i * 250) % 4000)), '');
  }
  return lines.join('\n') + '\n';
}

export const SAMPLE_EXISTING: ExistingEntry[] = [
  { importId: 'MP261202.0930', day: '2026-12-02', amount: 1500, accountId: 'mtn' },
  { importId: 'MP261203.1200', day: '2026-12-03', amount: 500, accountId: 'mtn' },
  { importId: 'MP261204.1700', day: '2026-12-04', amount: 6500, accountId: 'mtn' },
  { importId: null, day: '2026-12-14', amount: 2000, accountId: 'mtn' },
  { importId: null, day: '2026-12-13', amount: 8000, accountId: 'mtn' },
  { importId: null, day: '2026-12-09', amount: 3000, accountId: 'mtn' },
];
