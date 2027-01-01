// Help's questions and answers, in topics. Plain words, matched to what the
// app does today. Each answer may point to the page it is about.

export type HelpQuestion = { id: string; q: string; a: string; link?: { label: string; href: string } };
export type HelpTopic = { id: string; title: string; items: HelpQuestion[] };

export const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'start',
    title: 'Getting started',
    items: [
      { id: 'bank', q: 'Is Dredda a bank?', a: 'Not yet. Dredda is a planner and tracker. Your money stays in your bank, your mobile money account or your cash bag, and Dredda keeps the record.' },
      { id: 'by-hand', q: 'Why do I add my money myself?', a: 'Each entry takes seconds and makes you notice where your money goes. That small habit is what keeps plans on track.' },
      { id: 'devices', q: 'Can I use it on my phone and my computer?', a: 'Yes. Sign in with the same email and your records follow you. The first time you sign in on a phone or computer, you set your PIN for it.' },
      { id: 'currency', q: 'What currency does Dredda use?', a: 'Amounts are in FCFA for now.', link: { label: 'Open Preferences', href: '/settings/preferences' } },
    ],
  },
  {
    id: 'entries',
    title: 'Adding entries',
    items: [
      { id: 'add', q: 'How do I add an entry?', a: 'Press Add entry, or the plus button on a phone. Pick an expense, income, savings entry, transfer or debt, type the amount and check the details.', link: { label: 'Add an entry', href: '/new' } },
      { id: 'add-money', q: 'Why can I not just add money to a wallet?', a: 'Money always comes from somewhere. Record it as income, a transfer from another wallet, or money borrowed, so your records explain every balance.' },
      { id: 'mistake', q: 'I made a mistake. Can I fix it?', a: 'Yes. Open the entry in Transactions to change it. Balances and totals are worked out for you, so they always add up.', link: { label: 'Open Transactions', href: '/transactions' } },
      { id: 'date', q: 'Can I record something from another day?', a: 'Yes. Every entry starts at today and the time now, and you can change both before you save.' },
      { id: 'delete', q: 'How do I delete entries?', a: 'In Transactions, select the entries and choose Delete. On a phone, press and hold a row to start selecting.', link: { label: 'Open Transactions', href: '/transactions' } },
      { id: 'planned', q: 'What does planned or not planned mean?', a: 'A planned expense is paid for an item in one of your baskets. Anything else is not planned, and you pick a category for it instead.' },
    ],
  },
  {
    id: 'wallets',
    title: 'Wallets',
    items: [
      { id: 'wallet', q: 'What is a wallet?', a: 'Anywhere you keep money: a current account, mobile money, cash, a savings account or a prepaid card. You can have several of the same kind. All of them together make your Account balance.', link: { label: 'Open Wallets', href: '/wallets' } },
      { id: 'balance', q: 'Why can I not change a wallet balance?', a: 'Balances come from your entries, so they cannot be typed in. If a wallet does not match what you really hold, count it in Reconcile wallets and Dredda records the difference.', link: { label: 'Reconcile wallets', href: '/settings/reconcile' } },
      { id: 'block', q: 'What does blocking a wallet do?', a: 'Its money becomes savings and cannot be spent. You can still move it to a spending wallet, or unblock it for an expense.' },
      { id: 'delete-wallet', q: 'How do I delete a wallet?', a: 'Open the wallet, choose Edit, then Delete. Dredda tells you first what happens to its records.' },
    ],
  },
  {
    id: 'plans',
    title: 'Baskets and budget',
    items: [
      { id: 'basket', q: 'What is a basket?', a: 'A basket is a plan for money coming in, going out or being saved, such as rent, school or a side business. It holds items, each with a category, a due date and a wallet.', link: { label: 'Open Baskets', href: '/baskets' } },
      { id: 'budget', q: 'How is my budget made?', a: 'Each month builds itself from your baskets. To change it, change the baskets, or use the menu on the Budget page.', link: { label: 'Open Budget', href: '/budget' } },
      { id: 'one-time', q: 'Where do one-off expenses go?', a: 'Each month has its own one-time basket for that month\'s extra expenses.' },
      { id: 'archive-basket', q: 'Can I get an archived basket back?', a: 'Yes. Archived baskets keep their history and can be restored from Settings.', link: { label: 'Archived baskets', href: '/settings/archived-baskets' } },
    ],
  },
  {
    id: 'payments',
    title: 'Payments, debts and investments',
    items: [
      { id: 'calendar', q: 'How do I see what is due?', a: 'The Payments calendar shows every planned payment and debt repayment by day. Choose Pay on one to open the expense already filled in, or use Ready to pay to pay what your money covers in one go.', link: { label: 'Open Payments calendar', href: '/payments' } },
      { id: 'debt', q: 'How do I keep track of a debt?', a: 'Add it in Debts, whether you owe it or are owed it. Record each repayment as it happens and Dredda shows what is left.', link: { label: 'Open Debts', href: '/debts' } },
      { id: 'investment', q: 'How do investments work?', a: 'Record what you put in and the returns you expect. Dredda shows how much has been recovered, and every return after that is profit.', link: { label: 'Open Investments', href: '/investments' } },
    ],
  },
  {
    id: 'review',
    title: 'Forecast and analytics',
    items: [
      { id: 'forecast', q: 'What does the forecast show?', a: 'Where your money is heading, from what you hold and what your baskets say is coming in and going out.', link: { label: 'Open Forecast', href: '/forecast' } },
      { id: 'cushion', q: 'What is the cushion?', a: 'The least you want to keep. Dredda warns you when the forecast drops below it. Set it in Preferences.', link: { label: 'Open Preferences', href: '/settings/preferences' } },
    ],
  },
  {
    id: 'categories',
    title: 'Categories and notifications',
    items: [
      { id: 'new-category', q: 'Can I make my own categories?', a: 'Yes, at any time. Choose New category wherever you pick one, or add it in Settings. Say what each one covers so the right one is picked every time.', link: { label: 'Open Categories', href: '/settings/categories' } },
      { id: 'notifications', q: 'Why do I only see a few notifications?', a: 'Dredda keeps your 5 most important ones, the most urgent first. Turn off the kinds you do not need in Settings.', link: { label: 'Open Notifications settings', href: '/settings/notifications' } },
    ],
  },
  {
    id: 'data',
    title: 'Your data',
    items: [
      { id: 'import', q: 'Can I bring in my old records?', a: 'Yes. Import a CSV file in Settings. Dredda checks for repeats, so the same transaction is not added twice. A full backup can be brought into an account with nothing in it yet.', link: { label: 'Import data', href: '/settings/import' } },
      { id: 'export', q: 'Can I download my records?', a: 'Yes, as CSV, Excel or PDF, for yourself or your accountant.', link: { label: 'Export data', href: '/settings/export' } },
      { id: 'unaccounted', q: 'What is unexplained money?', a: 'When you count a wallet and it holds more or less than Dredda expected, the difference is recorded as unexplained money, so your balance is right again.', link: { label: 'Balance checks', href: '/settings/balance-check' } },
    ],
  },
  {
    id: 'security',
    title: 'PIN and security',
    items: [
      { id: 'forgot-pin', q: 'I forgot my PIN.', a: 'On the Enter PIN screen, choose Forgot your PIN. Enter your password, then set a new PIN.' },
      { id: 'tries', q: 'What happens after wrong PINs?', a: 'After 5 wrong tries in a row, Dredda asks you to sign in again with your password.' },
      { id: 'lock', q: 'Why does Dredda ask for my PIN again?', a: 'It locks when it has been in the background for a while, 5 minutes unless you change it, so nobody else can open it.', link: { label: 'Open Security', href: '/settings/security' } },
      { id: 'password', q: 'How do I change my password?', a: 'In Security, choose Change password. Dredda sends a link to your email.', link: { label: 'Open Security', href: '/settings/security' } },
    ],
  },
];

/** Questions whose words include every word typed, in topic order. */
export function searchHelp(topics: HelpTopic[], words: string): { topic: HelpTopic; item: HelpQuestion }[] {
  const parts = words.toLowerCase().split(/\s+/).filter(Boolean);
  if (!parts.length) return [];
  return topics.flatMap((topic) =>
    topic.items
      .filter((item) => {
        const text = `${topic.title} ${item.q} ${item.a}`.toLowerCase();
        return parts.every((p) => text.includes(p));
      })
      .map((item) => ({ topic, item })),
  );
}
