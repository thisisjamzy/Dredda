// Currency as people read it (build brief D4). Pure.

import { CURRENCY_CODES, currencyName } from '@/src/core/viewmodels/currencies';

export { CURRENCY_CODES, currencyName };

/** What follows an amount: FCFA for the CFA franc, else the code. */
export const unitOf = (code: string) => (code === 'XAF' || !code ? 'FCFA' : code);

const SHORT: Record<string, string> = {
  XAF: 'CFA franc',
  XOF: 'West African CFA franc',
  NGN: 'naira',
  GHS: 'cedis',
  KES: 'Kenyan shillings',
  ZAR: 'rand',
  EGP: 'Egyptian pounds',
  USD: 'US dollars',
  EUR: 'euros',
  GBP: 'pounds',
  CAD: 'Canadian dollars',
  AUD: 'Australian dollars',
  JPY: 'yen',
  CNY: 'yuan',
  INR: 'rupees',
  BRL: 'reais',
  MXN: 'Mexican pesos',
  CHF: 'Swiss francs',
  SEK: 'kronor',
  AED: 'dirhams',
};

/** "naira (NGN)", for the banner. */
export const shortName = (code: string) => `${SHORT[code] ?? code} (${code})`;

/** "CFA franc, FCFA", "Nigerian naira, NGN" */
export const choiceName = (code: string) => (code === 'XAF' ? 'CFA franc, FCFA' : `${currencyName(code)}, ${code}`);

/** The banner while amounts are not in the home currency. */
export const bannerLine = (display: string) => `Showing amounts in ${shortName(display)}. Converted at each day's rate; cash at your exchange rate.`;

const ZONES: [RegExp, string, string][] = [
  [/^Africa\/Lagos$/, 'NGN', 'Nigeria'],
  [/^Africa\/(Douala|Libreville|Malabo|Bangui|Ndjamena|Brazzaville)$/, 'XAF', 'Central Africa'],
  [/^Africa\/(Abidjan|Dakar|Bamako|Ouagadougou|Niamey|Lome|Porto-Novo|Bissau)$/, 'XOF', 'West Africa'],
  [/^Africa\/Accra$/, 'GHS', 'Ghana'],
  [/^Africa\/Nairobi$/, 'KES', 'Kenya'],
  [/^Africa\/Johannesburg$/, 'ZAR', 'South Africa'],
  [/^Africa\/Cairo$/, 'EGP', 'Egypt'],
  [/^Europe\/London$/, 'GBP', 'the United Kingdom'],
  [/^Europe\/Zurich$/, 'CHF', 'Switzerland'],
  [/^Europe\/Stockholm$/, 'SEK', 'Sweden'],
  [/^Europe\//, 'EUR', 'Europe'],
  [/^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax)$/, 'CAD', 'Canada'],
  [/^America\/(Mexico_City|Cancun|Monterrey|Tijuana)$/, 'MXN', 'Mexico'],
  [/^America\/Sao_Paulo$/, 'BRL', 'Brazil'],
  [/^America\//, 'USD', 'the United States'],
  [/^Asia\/Tokyo$/, 'JPY', 'Japan'],
  [/^Asia\/Shanghai$/, 'CNY', 'China'],
  [/^Asia\/(Kolkata|Calcutta)$/, 'INR', 'India'],
  [/^Asia\/Dubai$/, 'AED', 'the United Arab Emirates'],
  [/^Australia\//, 'AUD', 'Australia'],
];

/** "Where you are", from the device's time zone. */
export function whereYouAre(timeZone: string): { code: string; place: string } | null {
  const hit = ZONES.find(([re]) => re.test(timeZone));
  return hit ? { code: hit[1], place: hit[2] } : null;
}

/** The picker's list: where you are first after the one in use, then the rest; filtered by name or code. */
export function currencyChoices(current: string, here: string | null, search: string): string[] {
  const q = search.trim().toLowerCase();
  const order = [current, ...(here && here !== current ? [here] : []), ...CURRENCY_CODES.filter((c) => c !== current && c !== here)];
  return order.filter((c) => !q || c.toLowerCase().includes(q) || currencyName(c).toLowerCase().includes(q) || (SHORT[c] ?? '').toLowerCase().includes(q));
}

/** "1 EUR = 700 FCFA": one unit of the money got, in what was given. */
export function rateLine(x: { fromAmount: number; fromCurrency: string; toAmount: number; toCurrency: string }, fmt: (n: number) => string): string {
  if (!(x.fromAmount > 0) || !(x.toAmount > 0)) return '';
  const each = x.fromAmount / x.toAmount;
  const shown = each >= 100 ? fmt(each) : String(Math.round(each * 100) / 100);
  return `1 ${unitOf(x.toCurrency)} = ${shown} ${unitOf(x.fromCurrency)}`;
}

/** "The market rate today is 1 EUR = 655.96 FCFA, so this exchange cost you 6.7% more." */
export function marketLine(toCurrency: string, fromCurrency: string, market: number | null, share: number | null, today: boolean): string {
  if (market == null || share == null) return 'There is no market rate for this pair yet.';
  const rate = `1 ${unitOf(toCurrency)} = ${Math.round(market * 100) / 100} ${unitOf(fromCurrency)}`;
  const pct = Math.round(Math.abs(share) * 1000) / 10;
  const when = today ? 'today' : 'that day';
  if (pct < 0.1) return `The market rate ${when} is ${rate}, the same as yours.`;
  return `The market rate ${when} is ${rate}, so this exchange cost you ${pct}% ${share > 0 ? 'more' : 'less'}.`;
}
