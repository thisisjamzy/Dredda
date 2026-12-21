import { ArrowRight, CircleCheck } from 'lucide-react';
import { Amount, shortDay, type MoneyToMove as Move, unit } from '@/src/entities/Money';
import { ButtonLink } from '@/src/shared/ui';
import styles from './HomeSections.module.css';

type Props = { move: Move | null; walletName: (id: string) => string };

/** The wallet that will run short before its bills go out, and where the
 *  money to cover it can come from. */
export function MoneyToMove({ move, walletName }: Props) {
  if (!move)
    return (
      <section aria-labelledby="move-title">
        <h2 id="move-title" className={styles.h2}>
          Money to move
        </h2>
        <p className={styles.allCovered}>
          <CircleCheck size={20} aria-hidden className={styles.red} />
          Every wallet can cover the bills it pays this month.
        </p>
      </section>
    );

  const to = walletName(move.toId);
  const href = `/new?type=transfer&from=${move.fromId}&to=${move.toId}&amount=${Math.round(move.amount)}`;
  return (
    <section aria-labelledby="move-title">
      <h2 id="move-title" className={styles.h2}>
        Money to move
      </h2>
      <p className={styles.bigAmount}>
        <Amount value={move.amount} />
        <span className={styles.amountUnit}> {unit()}</span>
      </p>
      <p className={styles.muted}>Move it by {shortDay(move.by)} to cover your bills</p>
      <div className={styles.moveRoute} aria-label={`From ${walletName(move.fromId)} to ${to}`}>
        <span className={`${styles.moveWallet} ${styles.moveFrom}`}>{walletName(move.fromId)}</span>
        <ArrowRight size={20} aria-hidden />
        <span className={`${styles.moveWallet} ${styles.moveTo}`}>{to}</span>
      </div>
      <dl className={styles.moveFigures}>
        <div>
          <dt>In {to} now</dt>
          <dd>
            <Amount value={move.inWallet} />
          </dd>
        </div>
        <div>
          <dt>Bills due from it</dt>
          <dd>
            <Amount value={move.billsDue} />
          </dd>
        </div>
        <div>
          <dt>Short by</dt>
          <dd className={styles.red}>
            <Amount value={move.amount} />
          </dd>
        </div>
      </dl>
      <ButtonLink href={href} className={styles.moveButton}>
        Move money
      </ButtonLink>
    </section>
  );
}
