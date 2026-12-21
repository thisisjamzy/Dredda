import { ArrowDownLeft, Bell, Check, Download, Heart, Lock, LogOut, MessageSquare, ShoppingBasket, SlidersHorizontal, Tag, Upload, UserRound, Wallet, type LucideIcon } from 'lucide-react';

export type SettingsSection = 'profile' | 'preferences' | 'notifications' | 'categories' | 'reconcile' | 'checks' | 'archived' | 'import' | 'export' | 'security' | 'unaccounted' | 'checkin' | 'request' | 'requests' | 'currency' | 'exchange';

export interface SectionInfo {
  id: SettingsSection;
  label: string;
  href: string;
  icon: LucideIcon;
  /** The line under its heading. */
  lead: string;
}

const s = (id: SettingsSection, label: string, href: string, icon: LucideIcon, lead: string): SectionInfo => ({ id, label, href, icon, lead });

export const SECTIONS: SectionInfo[] = [
  s('profile', 'Profile', '/settings/profile', UserRound, 'How you appear in Dredda and on what you share.'),
  s('preferences', 'Preferences', '/settings/preferences', SlidersHorizontal, 'Change how Dredda counts and shows your money.'),
  s('notifications', 'Notifications', '/settings/notifications', Bell, 'What Dredda tells you about, and when.'),
  s('categories', 'Categories', '/settings/categories', Tag, 'The names your entries are grouped under.'),
  s('currency', 'Currency', '/settings/currency', ArrowDownLeft, 'Every amount in Dredda shows in one currency. Switch it when you travel; old records are converted too, so 24 dollars never turns into 24 naira.'),
  s('reconcile', 'Reconcile wallets', '/settings/reconcile', Wallet, 'Count what each wallet holds right now. Dredda compares it with what it expects.'),
  s('checks', 'Balance checks', '/settings/balance-check', Check, 'Every time you counted your wallets. Revert one to undo what it recorded.'),
  s('archived', 'Archived baskets', '/settings/archived-baskets', ShoppingBasket, 'Baskets you no longer use. Their history stays in your records.'),
  s('import', 'Import data', '/settings/import', Upload, 'Bring in entries from a statement, or everything from Dreda.'),
  s('export', 'Export data', '/settings/export', Download, 'Download your records to keep, to share with an accountant, or to import again.'),
  s('checkin', 'Money check-in', '/check-in', Heart, 'Eight questions on how you feel about money, and what has changed since you started.'),
  s('request', 'Request a feature', '/settings/feature-request', MessageSquare, 'Tell us what you wish Dredda could do. We read every request.'),
  s('security', 'Security', '/settings/security', Lock, 'Your PIN and how you sign in.'),
];

/** Pages inside a section: they keep its place in the list. */
const INSIDE: SectionInfo[] = [
  s('unaccounted', 'Unaccounted money', '/settings/unaccounted', Wallet, 'What went in or out without a record, from every time you reconciled.'),
  s('exchange', 'Record an exchange', '/settings/currency/exchange', ArrowDownLeft, 'For cash you changed yourself, at the rate you really got. Spending from this cash uses this rate.'),
  s('requests', 'Your requests', '/settings/feature-requests', MessageSquare, 'What you asked for, and where it is now.'),
];
export const PARENT: Partial<Record<SettingsSection, SettingsSection>> = { unaccounted: 'checks', requests: 'request', exchange: 'currency' };

export const sectionOf = (id: SettingsSection) => [...SECTIONS, ...INSIDE].find((x) => x.id === id)!;

/** The phone's list, in its groups. */
export const PHONE_GROUPS: { label: string; ids: SettingsSection[] }[] = [
  { label: 'Your money', ids: ['preferences', 'notifications', 'categories', 'currency'] },
  { label: 'Your data', ids: ['reconcile', 'checks', 'archived', 'import', 'export', 'checkin', 'request'] },
  { label: 'Account', ids: ['security'] },
];

export const SIGN_OUT_ICON = LogOut;
