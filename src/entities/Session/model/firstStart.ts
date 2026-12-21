// First start (build brief D1): four walkthrough screens, then Your
// categories, then the first money check-in. Shown once per account, and
// only to accounts made after this release. Pure.

/** Accounts made from this day on see the first start; older ones never do. */
export const FIRST_START_FROM = new Date(Date.UTC(2026, 11, 21));

/** users/{uid}/settings/onboarding */
export interface Onboarding {
  tourDoneAt?: Date | null;
  tourSkippedAt?: Date | null;
  categoriesDoneAt?: Date | null;
  checkInSeenAt?: Date | null;
}

/** Whether to send this account to the walkthrough. An account with no
 *  creation date (a read that failed) never is, so it is never stuck. */
export function needsFirstStart(createdAt: Date | null, onboarding: Onboarding | null): boolean {
  if (!createdAt || createdAt < FIRST_START_FROM) return false;
  return !onboarding?.tourDoneAt && !onboarding?.tourSkippedAt;
}

export interface TourStep {
  title: string;
  text: string;
  picture: string;
  alt: string;
}

/** The four walkthrough screens, as designed. */
export const TOUR: TourStep[] = [
  {
    title: 'Every wallet, side by side',
    text: 'Add your bank, mobile money, cash and savings. Dredda keeps them in one place and adds them up for you.',
    picture: '/start/tour-wallets.webp',
    alt: 'The Wallets page: where your money sits, with a card for each wallet',
  },
  {
    title: 'Record it in seconds',
    text: 'Note what comes in and goes out. Say if it was planned, and mark the emergencies, so you can plan for them next time.',
    picture: '/start/tour-record.webp',
    alt: 'New entry: an expense of 12 000 FCFA typed on the number pad',
  },
  {
    title: 'Plan with baskets',
    text: 'Rent, school fees, a trip. Give each one an amount and a date, and your monthly budget builds itself.',
    picture: '/start/tour-baskets.webp',
    alt: 'The Baskets page: regular spending each month and a list of baskets',
  },
  {
    title: 'See what is coming',
    text: 'Bills on a real calendar and the next six months at a glance, so a tight month never takes you by surprise.',
    picture: '/start/tour-coming.webp',
    alt: 'The Forecast page: the lowest point ahead and the money left at the end of each month',
  },
];

/** "/start/tour/2" for a step number from the address; null when it is not one. */
export function tourIndex(step: string | undefined): number | null {
  const n = Number(step);
  return Number.isInteger(n) && n >= 1 && n <= TOUR.length ? n - 1 : null;
}

/** What a new account starts with when it has no categories at all
 *  (Dreda's ensureUserDoc makes none): the design's list. */
export const STARTER_CATEGORIES: { type: 'Expense' | 'Income'; names: string[] }[] = [
  { type: 'Expense', names: ['Food', 'Transport', 'Bills', 'Phone and internet', 'Restaurants', 'School', 'Health', 'Clothes', 'Family', 'Gifts', 'Home', 'Personal care'] },
  { type: 'Income', names: ['Salary', 'Business', 'Gifts received', 'Other income'] },
];
