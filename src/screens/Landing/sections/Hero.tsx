import Image from 'next/image';
import { InstallButton } from '@/src/features/InstallApp';
import { PressLink } from '@/src/shared/ui';
import { hero, points } from '../content';
import styles from '../Landing.module.css';

export function Hero() {
  return (
    <>
      <section className={`container ${styles.hero}`}>
        <div className={styles.heroText}>
          <p className={`text-caption ${styles.tag}`}>{hero.tag}</p>
          <h1 className={styles.display}>{hero.title}</h1>
          <p className={styles.lead}>{hero.lead}</p>
          <div className={styles.buttons}>
            <InstallButton block />
            <PressLink href="/welcome" className={`${styles.outlineButton} ${styles.large} ${styles.blockMobile}`}>
              Open in browser
            </PressLink>
          </div>
          <p className="text-body-sm text-muted">{hero.note}</p>
        </div>
        <div className={styles.heroArt}>
          <div className={styles.heroPhoto}>
            <Image src="/photos/hero-market.jpg" alt="A trader smiling at her market stall" fill priority sizes="(min-width: 1024px) 520px, 100vw" className={styles.cover} />
          </div>
          <Image src="/landing/hero-phone.webp" alt="Dredda's Home screen: an account balance of 600 000 FCFA, 412 000 spendable" width={455} height={954} priority className={styles.heroPhone} />
        </div>
      </section>
      <div className={styles.gap} />
      <section className={`container ${styles.points}`} aria-label="Why Dredda">
        {points.map(({ icon: Icon, title, text }) => (
          <div key={title} className={styles.point}>
            <span className={styles.iconCircle}>
              <Icon size={20} aria-hidden />
            </span>
            <div>
              <h2 className={styles.itemTitle}>{title}</h2>
              <p className="text-body-sm text-muted">{text}</p>
            </div>
          </div>
        ))}
      </section>
      <div className={styles.gap} />
    </>
  );
}
