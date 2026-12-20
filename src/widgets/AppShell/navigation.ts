// Where people can go (handover section 4). The web nav bar shows Home and
// the Track, Plan and Review menus; Account sits behind the avatar. The
// tablet drawer lists every group. The mobile bottom bar has its own five.
import {
  ArrowDownUp,
  Calendar,
  ChartNoAxesColumn,
  CircleArrowOutUpRight,
  CircleHelp,
  HandCoins,
  House,
  PieChart,
  Settings,
  ShoppingBasket,
  Tag,
  TrendingUp,
  UserRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export type NavItem = { label: string; href: string; icon: LucideIcon; hint?: string };
export type NavGroup = { label: string; items: NavItem[] };

export const homeItem: NavItem = { label: 'Home', href: '/home', icon: House };
export const newEntryHref = '/new';

export const navGroups: NavGroup[] = [
  {
    label: 'Track',
    items: [
      { label: 'Transactions', href: '/transactions', icon: ArrowDownUp, hint: 'Everything that came in and went out' },
      { label: 'Wallets', href: '/wallets', icon: Wallet, hint: 'Where your money sits' },
      { label: 'Debts', href: '/debts', icon: HandCoins, hint: 'What you owe and are owed' },
      { label: 'Investments', href: '/investments', icon: CircleArrowOutUpRight, hint: 'Money that should pay back' },
    ],
  },
  {
    label: 'Plan',
    items: [
      { label: 'Budget', href: '/budget', icon: PieChart, hint: 'This month, built from your baskets' },
      { label: 'Baskets', href: '/baskets', icon: ShoppingBasket, hint: 'Your plans for money in and out' },
      { label: 'Payments calendar', href: '/payments', icon: Calendar, hint: 'What is due and when' },
    ],
  },
  {
    label: 'Review',
    items: [
      { label: 'Analytics', href: '/analytics', icon: ChartNoAxesColumn, hint: 'How your money is doing' },
      { label: 'Forecast', href: '/forecast', icon: TrendingUp, hint: 'The next six months' },
    ],
  },
];

export const accountGroup: NavGroup = {
  label: 'Account',
  items: [
    { label: 'Profile', href: '/profile', icon: UserRound },
    { label: 'Settings', href: '/settings', icon: Settings },
    { label: 'Categories', href: '/settings/categories', icon: Tag },
    { label: 'Help', href: '/help', icon: CircleHelp },
  ],
};

/** The same group in the phone menu and the tablet drawer, where the
 *  person's own row opens the profile. */
export const appGroup: NavGroup = { label: 'Your app', items: accountGroup.items.filter((i) => i.href !== '/profile') };

/** The mobile bottom bar: Home, Wallets, the plus button, Baskets, Budget. */
export const bottomBarItems: (NavItem | 'new')[] = [
  homeItem,
  { label: 'Wallets', href: '/wallets', icon: Wallet },
  'new',
  { label: 'Baskets', href: '/baskets', icon: ShoppingBasket },
  { label: 'Budget', href: '/budget', icon: PieChart },
];

/** True when the current path sits under the item's page. */
export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The group a path belongs to, for highlighting a web menu. */
export function groupFor(pathname: string): string | null {
  for (const g of navGroups) if (g.items.some((i) => isActive(pathname, i.href))) return g.label;
  return null;
}
