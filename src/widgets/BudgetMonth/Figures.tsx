import Link from 'next/link';
import { AlertCircle, ArrowUpRight, CalendarDays, PieChart, Repeat, ShoppingBasket, Tag, Vault, Wallet, type LucideIcon } from 'lucide-react';
import { Amount, type BudgetFigure, type StatIconName } from '@/src/entities/Money';
import { SplitBar } from '@/src/shared/ui';
import styles from './BudgetMonth.module.css';

const ICONS: Record<StatIconName, LucideIcon> = {
  expenses: ArrowUpRight,
  savings: Vault,
  notPlanned: PieChart,
  unplanned: AlertCircle,
  every: Repeat,
  once: ShoppingBasket,
  over: AlertCircle,
  left: Wallet,
  often: Tag,
  month: CalendarDays,
};

/** The month's figures, two to a row, with a line between them. */
export function Figures({ figures }: { figures: BudgetFigure[] }) {
  return (
    <dl className={styles.figures}>
      {figures.map((f) => {
        const Icon = ICONS[f.icon];
        return (
          <div key={f.key} className={styles.figure}>
            <dt className={styles.figureLabel}>
              <Icon size={16} aria-hidden className={styles.red} />
              {f.short ? (
                <>
                  <span className={styles.labelShort}>{f.short}</span>
                  <span className={styles.labelFull}>{f.label}</span>
                </>
              ) : (
                <span>{f.label}</span>
              )}
            </dt>
            <dd className={styles.figureValue}>
              {f.text ?? <Amount value={f.value} />}
            </dd>
            {f.emergency && (
              <dd className={styles.emergency}>
                <span>
                  <Amount value={f.emergency.value} />
                  <span className={styles.asterisk}>*</span> of it was an emergency
                </span>
                <SplitBar share={f.emergency.share} />
              </dd>
            )}
            <dd>
              {f.href ? (
                <Link href={f.href} className={styles.figureLink}>
                  {f.sub}
                </Link>
              ) : (
                <span className={styles.figureSub}>{f.sub}</span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
