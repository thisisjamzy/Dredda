// The design's Forecast sample (Ama, Tuesday 15 December 2026), for the
// development preview only (?preview, never in production). The sample
// baskets as Budget has them, with what the Forecast design adds from
// January: school at 50 000, a wedding gift, a new phone and the car
// insurance on 3 May. Shop sales stay at 180 000 a month, also in the
// months with five Mondays. The sample's two debts are not in that design,
// so they are left out here; live data always counts debts.

import { addMonths, buildMonthBudget } from '@/src/core/shared/budget/monthBudget';
import type { BasketItemSource } from '../model/baskets';
import { FORECAST_MONTHS, forecastRows, type ForecastInput } from '../model/forecast';
import { balanceOf } from '../model/home';
import { SAMPLE_BASKET_ITEMS } from './sampleBaskets';
import { sampleMonthInput } from './sampleBudget';
import { SAMPLE_WALLETS } from './sampleHome';

const stamp = (y: number, m: number, d: number) => ({ toDate: () => new Date(y, m, d) }) as unknown as NonNullable<BasketItemSource['dueDate']>;
const find = (basket: string, id: string) => SAMPLE_BASKET_ITEMS[basket].find((i) => i.id === id)!;
const once = { frequency: 'Once' as const, interval: 1 };

const ITEMS: typeof SAMPLE_BASKET_ITEMS = {
  ...SAMPLE_BASKET_ITEMS,
  school: [{ ...find('school', 'fees'), name: 'School', changesFrom: { '2027-01': { amount: 50000, dueDay: 30 } } }],
  onetime: [
    ...SAMPLE_BASKET_ITEMS.onetime,
    { ...find('onetime', 'gifts'), id: 'wedding', name: 'Wedding gift', amount: 100000, dueDate: stamp(2027, 1, 13), recurrence: once, accountId: 'everyday' },
    { ...find('onetime', 'gifts'), id: 'phone', name: 'New phone', amount: 150000, dueDate: stamp(2027, 2, 10), recurrence: once, accountId: 'mtn' },
  ],
  car: [{ ...find('car', 'carcover'), dueDate: stamp(2026, 4, 3) }],
  shop: [{ ...find('shop', 'takings'), monthOverrides: { '2027-03': { amount: 180000 }, '2027-05': { amount: 180000 } } } as BasketItemSource],
};

export function sampleForecast(): ForecastInput {
  const now = new Date(2026, 11, 15, 10, 0);
  return {
    now,
    spendable: balanceOf(SAMPLE_WALLETS).spendable,
    months: Array.from({ length: FORECAST_MONTHS + 2 }, (_, i) => addMonths('2026-12', i)).map((month) => ({ month, rows: forecastRows(buildMonthBudget(sampleMonthInput(month, ITEMS)), [], now, new Set(['holiday'])) })),
    pace: 45000,
    unplannedSpent: 26000,
    cushion: 100000,
  };
}
