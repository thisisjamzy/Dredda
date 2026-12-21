// The landing page's words and pictures, as written in the design file
// (Landing page, frames 424880, 426560 and 428558).
import { Banknote, CreditCard, Download, EyeOff, Landmark, Lock, PanelLeft, Repeat, Smartphone, Vault, type LucideIcon } from 'lucide-react';

export const sectionLinks = [
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Features', href: '#features' },
  { label: 'Who it is for', href: '#who-it-is-for' },
  { label: 'Help', href: '#questions' },
];

export const hero = {
  title: ['Big plans start small.', 'Dredda helps them grow.'],
  lead: 'Plan what is coming, track what has gone and see six months ahead. All in your browser, on any phone or computer.',
  people: 'Made for people who care about their spending',
  avatars: ['/photos/avatar-1.jpg', '/photos/avatar-2.jpg', '/photos/avatar-3.jpg'],
};

export const places: { title: string; items: { icon: LucideIcon; label: string }[] } = {
  title: 'Keep track of every place your money lives',
  items: [
    { icon: Smartphone, label: 'MTN Mobile Money' },
    { icon: Smartphone, label: 'Orange Money' },
    { icon: Landmark, label: 'Your bank' },
    { icon: Banknote, label: 'Cash bag' },
    { icon: Vault, label: 'Savings' },
    { icon: CreditCard, label: 'Prepaid card' },
  ],
};

export const needs = {
  title: 'Everything your money needs',
  lead: 'Plan, track and look ahead, all in one place.',
  move: { title: 'Money to move', text: 'Know what to move into each wallet, and by when.' },
  fcfa: { title: 'Built for FCFA', text: 'Salary, sales or allowance. Dredda fits the way you earn.', photo: '/photos/card-fcfa.jpg' },
  bills: { title: 'Bills, paid on time', text: 'Every payment on one calendar. Tick what you can cover and pay.' },
};

export const features = {
  title: 'Swap the notebook for something smarter',
  lead: 'Dredda does the sums, so you can get on with your day.',
  budget: { title: 'Bills sorted before payday', text: 'Dredda works out how much to move into each wallet, and by when, so every bill goes out on time.' },
  payments: { title: 'Every payment on one calendar', text: 'Bills, repayments and returns on a real month view.' },
  forecast: { title: 'Try it before you do it', text: 'Move a big payment or spend a little less, and see the next six months change.' },
  spending: {
    title: 'Spend without the guilt',
    text: 'Planned spending and the little extras sit side by side, so you see what is really going on. No telling off.',
    photo: '/photos/tile-spending.jpg',
  },
};

export const month = {
  title: 'Your month, clear as day',
  lead: 'The numbers that matter, without digging for them.',
  ahead: {
    title: 'See six months ahead',
    text: 'Your forecast, month by month.',
    // Heights as a share of the tallest bar.
    bars: [
      { label: 'Jan', share: 0.45 },
      { label: 'Feb', share: 0.62 },
      { label: 'Mar', share: 0.5 },
      { label: 'Apr', share: 0.78 },
      { label: 'May', share: 0.66 },
      { label: 'Jun', share: 1 },
    ],
  },
  planned: { title: 'December, nearly planned', percent: 72, caption: '142 000 of 198 000 FCFA has a plan', segments: 20, filled: 14 },
  locked: { title: 'Savings, locked away', text: 'Block a wallet and it stays put until you say so.' },
};

export const who = {
  title: ['Made for the way', 'you earn'],
  lead: 'Pay monthly, daily or now and then, Dredda works around it.',
  people: [
    { photo: '/photos/who-salary.jpg', title: 'Salary earners', text: 'Plan the month the day pay lands.', href: '#bills-before-payday' },
    { photo: '/photos/who-traders.jpg', title: 'Traders', text: 'See if this week covers stock and rent.', href: '#try-it-first' },
    { photo: '/photos/who-students.jpg', title: 'Students', text: 'Make a small allowance go further.', href: '#without-the-guilt' },
    { photo: '/photos/who-families.jpg', title: 'Families', text: 'Bills, school fees and a rainy day fund.', href: '#one-calendar' },
  ],
};

export const steps = {
  title: 'Set up in about five minutes',
  lead: 'Three steps and you are planning.',
  items: [
    { title: 'Install Dredda', text: 'Straight from your browser, on any phone or computer. Sign up with your email and set a PIN.' },
    { title: 'Add your wallets', text: 'Tell Dredda what each wallet holds today. That is your starting point.' },
    { title: 'Make your first basket', text: 'Rent, bills, a trip, a goal. Give each one an amount and a date, and you are planning.' },
  ],
};

export const control: { title: string; photo: string; points: { icon: LucideIcon; tone: 'pink' | 'ivory' | 'grey'; title: string; text: string }[] } = {
  title: 'Built so you stay in control',
  photo: '/photos/control.jpg',
  points: [
    { icon: Lock, tone: 'pink', title: 'Your money stays put', text: 'Dredda keeps the record, never the money.' },
    { icon: Download, tone: 'ivory', title: 'Take your data anywhere', text: 'Export your records, or bring old ones in from a CSV file.' },
    { icon: EyeOff, tone: 'grey', title: 'Hide your amounts', text: 'One tap hides every figure on the screen.' },
    { icon: Repeat, tone: 'ivory', title: 'Works how you earn', text: 'A monthly salary or daily sales, Dredda fits both.' },
  ],
};

export type Quote = { text: string; name: string; role: string; photo: string; placeholder?: boolean };

/** Real quotes, from real people who agreed to them. None yet. */
const realQuotes: Quote[] = [];

/** PLACEHOLDER, replace before launch: the quote in the design (Mireille,
 *  Trader, Douala) is made up to show the layout. Its text is kept as the
 *  design has it, for development only; the built site leaves it out, so a
 *  made-up quote never goes live as a real one. */
const sampleQuotes: Quote[] =
  process.env.NODE_ENV === 'production'
    ? []
    : [
        {
          text: 'I used to keep my sales in a notebook. Now I can see if this week covers stock and rent before I spend a franc.',
          name: 'Mireille',
          role: 'Trader, Douala',
          photo: '/photos/quote-placeholder.jpg',
          placeholder: true,
        },
      ];

/** With nothing to show, the whole section is left out. */
export const quotes = {
  title: 'Less guessing, more planning',
  items: realQuotes.length ? realQuotes : sampleQuotes,
};

/** Facts about the app, never numbers of users. */
export const figures = [
  { value: 6, unit: 'months', text: 'seen ahead in your forecast' },
  { value: 5, unit: 'kinds', text: 'of wallet, from bank to cash bag', dark: true },
  { value: 0, unit: 'FCFA', text: 'to install and start planning' },
  { value: 1, unit: 'tap', text: 'hides every amount on screen' },
];

export const install: { title: string; lead: string; devices: { icon: LucideIcon; title: string; text: string }[] } = {
  title: 'Install Dredda in seconds',
  lead: 'It opens in its own window like any other app, takes little space and updates itself.',
  devices: [
    { icon: Smartphone, title: 'On Android', text: 'Open Dredda in Chrome and tap Install.' },
    { icon: Smartphone, title: 'On iPhone and iPad', text: 'In Safari, tap Share, then Add to Home Screen.' },
    { icon: PanelLeft, title: 'On a computer', text: 'In Chrome or Edge, click Install Dredda.' },
  ],
};

export const questions = {
  title: 'Questions? We have answers.',
  items: [
    { q: 'Is Dredda a bank?', a: 'Not yet. Dredda is a planner and tracker. Your money stays in your bank, your mobile money account or your cash bag, and Dredda keeps the record.' },
    { q: 'Why do I add my money myself?', a: 'Each entry takes seconds and makes you notice where your money goes. That small habit is what keeps plans on track.' },
    { q: 'Can I use it on my phone and my computer?', a: 'Yes. Sign in with the same email and your records follow you.' },
    { q: 'What currency does Dredda use?', a: 'FCFA to start. Each wallet keeps its own currency, and you can show every amount in another one when you travel, at each day\'s rate.' },
    { q: 'I made a mistake. Can I fix it?', a: 'Yes. You can edit any entry, wallet or basket. Balances and totals are worked out for you, so they always add up.' },
    { q: 'Can I bring in my old records?', a: 'Yes. Import a CSV file in Settings. Every line gets an ID, so the same transaction is never added twice.' },
  ],
};

export const startToday = {
  title: 'Your big plans start today.',
  text: 'Install Dredda, add what you hold and make your first basket.',
};

export const footer = {
  columns: [
    { title: 'Product', links: [{ label: 'How it works', href: '#how-it-works' }, { label: 'Features', href: '#features' }, { label: 'Install Dredda', href: '#install' }] },
    { title: 'Help', links: [{ label: 'Questions', href: '#questions' }, { label: 'Contact us', href: '/contact' }] },
    { title: 'Company', links: [{ label: 'About', href: '/about' }, { label: 'Careers', href: '/careers' }] },
    { title: 'Legal', links: [{ label: 'Privacy', href: '/privacy' }, { label: 'Terms', href: '/terms' }] },
  ],
  note: 'Dredda is a money planner, not a bank. Your money stays with your bank, your mobile money provider or in your cash bag.',
  copyright: '© 2026 Dredda',
};
