import { ArrowDownLeft, ArrowDownUp, Calendar, ChartNoAxesColumn, HandCoins, PieChart, Settings, ShoppingBasket, TrendingUp, Wallet, type LucideIcon } from 'lucide-react';
import { PressLink } from '@/src/shared/ui';
import styles from './HomeSections.module.css';

const LINKS: { label: string; href: string; icon: LucideIcon; wideOnly?: boolean }[] = [
  { label: 'Wallets', href: '/wallets', icon: Wallet },
  { label: 'Baskets', href: '/baskets', icon: ShoppingBasket },
  { label: 'Budget', href: '/budget', icon: PieChart },
  { label: 'Income', href: '/income', icon: ArrowDownLeft },
  { label: 'Calendar', href: '/payments', icon: Calendar },
  { label: 'History', href: '/transactions', icon: ArrowDownUp, wideOnly: true },
  { label: 'Debts', href: '/debts', icon: HandCoins, wideOnly: true },
  { label: 'Forecast', href: '/forecast', icon: TrendingUp, wideOnly: true },
  { label: 'Analytics', href: '/analytics', icon: ChartNoAxesColumn, wideOnly: true },
  { label: 'Settings', href: '/settings', icon: Settings, wideOnly: true },
];

/** Round shortcuts under the balance: five on a phone, all of them on a tablet. */
export function QuickLinks() {
  return (
    <nav aria-label="Shortcuts" className={styles.quick}>
      {LINKS.map(({ label, href, icon: Icon, wideOnly }) => (
        <PressLink key={href} href={href} className={`${styles.quickLink} ${wideOnly ? styles.wideOnly : ''}`}>
          <span className={styles.quickIcon}>
            <Icon size={20} aria-hidden />
          </span>
          {label}
        </PressLink>
      ))}
    </nav>
  );
}
