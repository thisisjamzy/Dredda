import { Bell, Download, Lock, LogOut, SlidersHorizontal, Tag, Upload, UserRound, Wallet, type LucideIcon } from 'lucide-react';

export type SettingsSection = 'profile' | 'preferences' | 'notifications' | 'categories' | 'reconcile' | 'import' | 'export' | 'security';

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
  s('reconcile', 'Reconcile wallets', '/settings/balance-check', Wallet, 'Count what is in each wallet and see if it matches.'),
  s('import', 'Import data', '/settings/import', Upload, 'Bring in entries from a spreadsheet.'),
  s('export', 'Export data', '/settings/export', Download, 'Take a copy of your records with you.'),
  s('security', 'Security', '/settings/security', Lock, 'Your PIN and how you sign in.'),
];

export const sectionOf = (id: SettingsSection) => SECTIONS.find((x) => x.id === id)!;

/** The phone's list, in its groups. */
export const PHONE_GROUPS: { label: string; ids: SettingsSection[] }[] = [
  { label: 'Your money', ids: ['preferences', 'notifications', 'categories'] },
  { label: 'Your data', ids: ['reconcile', 'import', 'export'] },
  { label: 'Account', ids: ['security'] },
];

export const SIGN_OUT_ICON = LogOut;
