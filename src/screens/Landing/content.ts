// The landing page's words and pictures, as written in the design file
// (Landing page, frames 216851, 218496 and 221055).
import { Lock, ShoppingBasket, TrendingUp, Wallet, PiggyBank, ArrowLeftRight, LineChart, ClipboardCheck, type LucideIcon } from 'lucide-react';

export const sectionLinks = [
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Features', href: '#features' },
  { label: 'Who it is for', href: '#who-it-is-for' },
  { label: 'Questions', href: '#questions' },
];

export const hero = {
  tag: 'Plan, track and look ahead',
  title: 'Big plans start small.',
  lead: 'Dredda shows where your money is, plans where it should go and warns you months before it runs short. You record each franc yourself, and that small habit keeps you on track.',
  note: 'Works on Android, iPhone and computer. It installs from your browser, with no app store needed.',
};

export const points: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Wallet, title: 'Every wallet in one place', text: 'Cash, mobile money, bank and savings, side by side.' },
  { icon: ShoppingBasket, title: 'A plan for every franc', text: 'Baskets for bills, income and savings.' },
  { icon: TrendingUp, title: 'Six months ahead', text: 'See a hard month long before it comes.' },
  { icon: Lock, title: 'Your money stays put', text: 'Dredda keeps the record, never the money.' },
];

export const changes = {
  title: 'What changes when you use Dredda',
  lead: 'Dredda does not just count what you spent. It helps you decide before you spend, and warns you while there is still time.',
  items: [
    {
      photo: '/photos/change-spend.jpg',
      figure: '412 000 FCFA',
      caption: 'free to spend, out of 600 000',
      title: 'You know what you can spend',
      text: 'Dredda keeps spendable money apart from savings you have set aside, across every wallet. Ama holds 600 000 FCFA and sees at once that 412 000 is free to use.',
    },
    {
      photo: '/photos/change-bills.jpg',
      figure: '26 000 FCFA',
      caption: 'to move into MTN by Wed 30 Dec',
      title: 'Bills stop catching you out',
      text: 'Every bill sits in a basket with its due date and the wallet that pays it. When a wallet is short, Dredda says how much to move and by when.',
    },
    {
      photo: '/photos/change-forecast.jpg',
      figure: 'May 2027',
      caption: 'the month to watch, seen in December',
      title: 'You see hard months coming',
      text: 'The forecast looks six months ahead from your plans and your real spending pace. If May dips below your cushion, you find out in December, while there is time to act.',
    },
  ],
};

export const steps = {
  title: 'Get going in four steps',
  lead: 'Setting up takes about five minutes. After that, a few taps a day keep everything current.',
  items: [
    { image: '/landing/step-1.webp', title: 'Install Dredda and sign up', text: 'Create your account with your email, then set a 5-digit PIN to open the app quickly and safely.' },
    { image: '/landing/step-2.webp', title: 'Add your wallets', text: 'A wallet is anywhere you keep money: a current account, mobile money, a cash bag, a savings account or a prepaid card. Enter what each one holds today.' },
    { image: '/landing/step-3.webp', title: 'Make baskets for your plans', text: 'A basket is a plan: rent and bills every month, shop sales coming in bit by bit, or a trip in January. Add its items, due dates and the wallet that pays.' },
    { image: '/landing/step-4.webp', title: 'Record money as it moves', text: 'Two steps, mostly tapping: choose expense, income, savings or transfer, then the amount, basket and wallet. Your budget and forecast update themselves.' },
  ],
};

export type Feature = { key: string; icon: LucideIcon; tag: string; title: string; lead: string; points: string[]; screen: string };

export const features = {
  title: 'Everything Dredda does, and how it works',
  lead: 'Six parts work together. What you plan in baskets feeds your budget, what you record updates your wallets, and all of it shapes your forecast.',
  items: [
    {
      key: 'wallets',
      icon: Wallet,
      tag: 'Wallets',
      title: 'See every franc, wherever it sits',
      lead: 'Each wallet shows what it holds, what you can spend and what it must cover before its next bills.',
      points: [
        'Block a wallet to turn its money into savings you cannot spend by mistake',
        'Cash flow by week, month, quarter, year or all time',
        'How often you spend, and how much goes on things you did not plan',
        'Move money between wallets, with any charge recorded as a cost',
      ],
      screen: 'Wallet details',
    },
    {
      key: 'baskets',
      icon: ShoppingBasket,
      tag: 'Baskets',
      title: 'Plan before you spend',
      lead: 'Baskets hold everything you expect: money coming in, money going out and money you are saving. Each item knows its category, due date and wallet.',
      points: [
        'Income as a lump sum or bit by bit, like daily shop sales',
        'Bills that repeat each month, or one-off costs like a trip',
        'A one-time basket each month for the extras',
        'Share or print a basket like a receipt',
      ],
      screen: 'The Monthly bills basket',
    },
    {
      key: 'budget',
      icon: PiggyBank,
      tag: 'Budget',
      title: 'A budget that builds itself',
      lead: 'Your month comes straight from your baskets, so you never type it twice. It shows what has come in, what is paid and what is still to come.',
      points: [
        'The money to move between wallets so every bill can go out',
        'Spending you did not plan, kept in view so you can learn from it',
        'Past months to look back on, and the next month to prepare',
        'Any month exported as a PDF',
      ],
      screen: 'The December budget',
    },
    {
      key: 'transactions',
      icon: ArrowLeftRight,
      tag: 'Transactions',
      title: 'Every entry, easy to find',
      lead: 'All your money in and out sits in one list, newest first, with a summary on top.',
      points: [
        'Filter and sort by wallet, basket, item, date or amount',
        'Select several entries to share, print or delete',
        'Print a period, or share one entry as a PDF',
        'Search everything from anywhere with Ctrl K',
      ],
      screen: 'The transactions list',
    },
    {
      key: 'forecast',
      icon: LineChart,
      tag: 'Forecast',
      title: 'Know if your money will last',
      lead: 'Dredda adds your plans to your real spending pace and shows what will be left at the end of each of the next six months.',
      points: [
        'A cushion line marks the months that run too close',
        'Move a one-off payment to another month and see the effect at once',
        'Try a change, such as spending less or a month without shop sales',
        'Payments on a calendar or a board, month by month',
      ],
      screen: 'The six-month forecast',
    },
    {
      key: 'records',
      icon: ClipboardCheck,
      tag: 'Your records',
      title: 'Catch up without starting over',
      lead: 'Life gets busy. When a few entries slip, Dredda helps you put your records right in minutes.',
      points: [
        'Reconcile: enter what a wallet really holds and record the difference',
        'Import a CSV from your bank or mobile money, with repeats skipped',
        'Export your records whenever you like',
        'Reminders before bills are due',
      ],
      screen: 'Checking a wallet against what it holds',
    },
  ] satisfies Feature[],
};

export const pace = {
  photo: '/photos/band-pace.jpg',
  title: 'Your plans, your pace.',
  text: 'Whether money comes in once a month or a little every day, Dredda fits the way you earn.',
};

export const who = {
  title: 'Made for the way you earn and spend',
  items: [
    { photo: '/photos/who-salary.jpg', title: 'Salary earners', text: 'Plan the month the day pay arrives, and keep savings out of reach until you mean to use them.' },
    { photo: '/photos/who-traders.jpg', title: 'Traders and small businesses', text: 'Record sales that come in bit by bit, and see if they will cover stock, rent and school fees.' },
    { photo: '/photos/who-students.jpg', title: 'Students', text: 'Make a small allowance last, and see how much goes on things you did not plan.' },
    { photo: '/photos/who-families.jpg', title: 'Families', text: 'Keep household bills, school fees and a rainy day fund in clear baskets.' },
  ],
};

export const install = {
  title: 'Install Dredda in a few seconds',
  lead: 'Dredda is a web app that installs from your browser. It opens in its own window like any other app, takes little space and updates itself.',
  photo: '/photos/install.jpg',
  devices: [
    { key: 'android', title: 'On Android', steps: ['Open Dredda in Chrome.', 'Tap Install Dredda on this page.', 'Tap Install to confirm. Dredda joins your apps.'] },
    { key: 'iphone', title: 'On iPhone and iPad', steps: ['Open Dredda in Safari.', 'Tap the Share button.', 'Choose Add to Home Screen, then Add.'] },
    { key: 'computer', title: 'On a computer', steps: ['Open Dredda in Chrome or Edge.', 'Click Install Dredda on this page.', 'Dredda opens in its own window, ready in your dock or taskbar.'] },
  ],
};

export const questions = {
  title: 'Questions people ask',
  photo: '/photos/questions.jpg',
  items: [
    { q: 'Is Dredda a bank?', a: 'Not yet. Today Dredda is a planner and tracker. Your money stays in your bank, your mobile money account or your cash bag, and Dredda keeps the record.' },
    { q: 'Why do I enter my money myself?', a: 'Each entry takes seconds and makes you notice where your money goes. That small habit is what keeps plans on track.' },
    { q: 'Can I use it on my phone and my computer?', a: 'Yes. Sign in with the same email and your records follow you.' },
    { q: 'What currency does Dredda use?', a: 'Amounts are in FCFA.' },
    { q: 'I made a mistake. Can I fix it?', a: 'Yes. You can edit any entry, wallet or basket. Balances and totals are worked out for you, so they always add up.' },
    { q: 'Can I bring in my old records?', a: 'Yes. Import a CSV file in Settings. Every line gets an ID, so the same transaction is never added twice.' },
    { q: 'How do I remove the app?', a: 'Like any other app: press and hold its icon on your phone, or uninstall it from its window on a computer.' },
  ],
};

export const startToday = {
  photo: '/photos/start-today.jpg',
  title: 'Start with one wallet today.',
  text: 'Install Dredda, add what you hold and make your first basket. It takes about five minutes.',
};

export const footer = [
  { title: 'Product', links: [{ label: 'How it works', href: '#how-it-works' }, { label: 'Features', href: '#features' }, { label: 'Install Dredda', href: '#install' }] },
  { title: 'Help', links: [{ label: 'Questions', href: '#questions' }, { label: 'Contact us', href: '/contact' }] },
  { title: 'Legal', links: [{ label: 'Privacy', href: '/privacy' }, { label: 'Terms', href: '/terms' }] },
];
