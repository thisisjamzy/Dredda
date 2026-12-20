import { ArrowDownLeft, ArrowLeftRight, ShoppingBasket, Vault, type LucideIcon } from 'lucide-react';
import type { BasketFlow } from '@/src/entities/Money';
import styles from './BasketsOverview.module.css';

const ICON: Record<BasketFlow, LucideIcon> = { expense: ShoppingBasket, income: ArrowDownLeft, savings: Vault, transfer: ArrowLeftRight };

/** A basket's round icon: a basket to pay from, an arrow in for income, a vault for savings. */
export function BasketIcon({ flow, className }: { flow: BasketFlow; className?: string }) {
  const Icon = ICON[flow];
  return (
    <span className={`${styles.icon} ${className ?? ''}`} aria-hidden>
      <Icon size={18} />
    </span>
  );
}
