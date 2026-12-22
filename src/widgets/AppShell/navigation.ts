// Where people can go (handover section 4). The navigation down the side
// shows Home, Add entry, then Track, Plan and Review, with Settings and the
// person at its foot. The mobile bottom bar has its own five.
import {
  ArrowDownLeft,
  ArrowDownUp,
  Calendar,
  ChartNoAxesColumn,
  CircleArrowOutUpRight,
  CircleHelp,
  HandCoins,
  House,
  PieChart,
  Plus,
  ShoppingBasket,
  SlidersVertical,
  Tag,
  TrendingUp,
  UserRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export type NavItem = { label: string; href: string; icon: LucideIcon };
export type NavGroup = { label: string; items: NavItem[] };

export const homeItem: NavItem = { label: 'Home', href: '/home', icon: House };
export const newEntryHref = '/new';
export const addItem: NavItem = { label: 'Add entry', href: newEntryHref, icon: Plus };
export const settingsItem: NavItem = { label: 'Settings', href: '/settings', icon: SlidersVertical };

export const navGroups: NavGroup[] = [
  {
    label: 'Track',
    items: [
      { label: 'Transactions', href: '/transactions', icon: ArrowDownUp },
      { label: 'Wallets', href: '/wallets', icon: Wallet },
      { label: 'Debts', href: '/debts', icon: HandCoins },
      { label: 'Investments', href: '/investments', icon: CircleArrowOutUpRight },
    ],
  },
  {
    label: 'Plan',
    items: [
      { label: 'Income', href: '/income', icon: ArrowDownLeft },
      { label: 'Budget', href: '/budget', icon: PieChart },
      { label: 'Baskets', href: '/baskets', icon: ShoppingBasket },
      { label: 'Payments calendar', href: '/payments', icon: Calendar },
    ],
  },
  {
    label: 'Review',
    items: [
      { label: 'Analytics', href: '/analytics', icon: ChartNoAxesColumn },
      { label: 'Forecast', href: '/forecast', icon: TrendingUp },
    ],
  },
];

const profileItem: NavItem = { label: 'Profile', href: '/settings/profile', icon: UserRound };
const categoriesItem: NavItem = { label: 'Categories', href: '/settings/categories', icon: Tag };
const helpItem: NavItem = { label: 'Help', href: '/help', icon: CircleHelp };

/** The menu on the person's name, at the foot of the navigation. */
export const accountGroup: NavGroup = { label: 'Account', items: [profileItem, { ...settingsItem, label: 'Preferences' }, helpItem] };

/** The last group in the phone menu, where the person's own row opens the profile. */
export const appGroup: NavGroup = { label: 'Your app', items: [settingsItem, categoriesItem, helpItem] };

/** Every page Search can go to. */
export const allPages: NavItem[] = [homeItem, ...navGroups.flatMap((g) => g.items), settingsItem, categoriesItem, profileItem, helpItem];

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
