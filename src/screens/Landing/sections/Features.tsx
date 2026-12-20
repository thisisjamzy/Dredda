import Image from 'next/image';
import { ShoppingBag, ShoppingBasket } from 'lucide-react';
import { features } from '../content';
import { ArrowLink, FloatingCard, Reveal, SectionHead } from '../parts';
import styles from '../Landing.module.css';

const more = { label: 'See how it works', href: '#how-it-works' };

export function Features() {
  const { budget, payments, forecast, spending } = features;
  return (
    <section id="features" className={`container ${styles.section}`}>
      <SectionHead title={features.title} lead={features.lead} />
      <div className={styles.tiles}>
        <Reveal as="article" id="bills-before-payday" className={`${styles.tile} ${styles.tileRed} ${styles.tileWide}`}>
          <div className={styles.tileText}>
            <h3 className={styles.tileTitleBig}>{budget.title}</h3>
            <p>{budget.text}</p>
            <ArrowLink {...more} about={budget.title} tone="white" />
          </div>
          <div className={styles.art}>
            <Reveal kind="phone" className={styles.phone}>
              <Image src="/landing/phone-budget.webp" alt="The December budget: 400 000 FCFA expected, 130 000 already in" width={642} height={1346} sizes="257px" />
              <FloatingCard className={styles.phoneFloat} icon={<ShoppingBasket size={20} />} label="Rent basket" value="80 000 of 100 000" note="Ready by 28 Dec" />
            </Reveal>
          </div>
        </Reveal>

        <Reveal as="article" id="one-calendar" className={`${styles.tile} ${styles.tileBlack}`}>
          <div className={styles.tileText}>
            <h3 className={styles.tileTitle}>{payments.title}</h3>
            <p>{payments.text}</p>
            <ArrowLink {...more} about={payments.title} tone="white" />
          </div>
          <div className={styles.art}>
            <Reveal kind="phone" className={styles.phone}>
              <Image src="/landing/phone-payments.webp" alt="The payments calendar for December: 81 000 FCFA still to pay" width={580} height={1216} sizes="232px" />
            </Reveal>
          </div>
        </Reveal>

        <Reveal as="article" id="try-it-first" index={1} className={`${styles.tile} ${styles.tileIvory}`}>
          <div className={styles.tileText}>
            <h3 className={styles.tileTitle}>{forecast.title}</h3>
            <p>{forecast.text}</p>
            <ArrowLink {...more} about={forecast.title} tone="black" />
          </div>
          <div className={styles.art}>
            <Reveal kind="phone" className={styles.phone}>
              <Image src="/landing/phone-forecast.webp" alt="The forecast: a lowest point of 75 000 FCFA in the next six months" width={580} height={1216} sizes="232px" />
            </Reveal>
          </div>
        </Reveal>

        <Reveal as="article" id="without-the-guilt" className={`${styles.tile} ${styles.tilePink} ${styles.tileWide}`}>
          <div className={styles.tileText}>
            <h3 className={styles.tileTitleBig}>{spending.title}</h3>
            <p>{spending.text}</p>
            <ArrowLink {...more} about={spending.title} tone="black" />
          </div>
          <div className={styles.tilePhoto}>
            <Image src={spending.photo} alt="A shopkeeper smiling behind the counter" fill sizes="(min-width: 1024px) 648px, (min-width: 640px) 43vw, 100vw" className={styles.cover} />
            <FloatingCard className={styles.spendFloat}>
              <ul className={styles.spendList}>
                <li>
                  <span className={styles.spendIcon}>
                    <ShoppingBag size={20} />
                  </span>
                  <span className={styles.spendWords}>
                    <strong>Groceries</strong>
                    <span className="text-caption text-muted">Food, planned</span>
                  </span>
                  <strong>6 500</strong>
                </li>
                <li>
                  <span className={`${styles.spendIcon} ${styles.spendIconRed}`}>
                    <ShoppingBag size={20} />
                  </span>
                  <span className={styles.spendWords}>
                    <strong>Eating out</strong>
                    <span className={`text-caption ${styles.red}`}>Food, not planned</span>
                  </span>
                  <strong>8 000</strong>
                </li>
              </ul>
            </FloatingCard>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
