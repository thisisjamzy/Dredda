'use client';

import Image from 'next/image';
import { motion } from 'motion/react';
import { ArrowLeftRight, Check } from 'lucide-react';
import { InstallButton } from '@/src/features/InstallApp';
import { headlineStep, reveal, revealFrom, windowFrom } from '@/src/shared/motion/tokens';
import { PressLink } from '@/src/shared/ui';
import { hero, places } from '../content';
import { FloatingCard, Reveal, Rings } from '../parts';
import styles from '../Landing.module.css';

const shown = { opacity: 1, y: 0 };

export function Hero() {
  return (
    <section className={styles.hero}>
      <div className={styles.heroBlack} data-hero-black>
        <Rings className={styles.heroRings} count={10} first={70} step={60} />
      </div>
      <div className={`container ${styles.heroInner}`}>
        <h1 className={styles.display}>
          {hero.title.map((line, i) => (
            <motion.span key={line} className={i ? styles.displayRed : styles.displayLine} initial={revealFrom} animate={shown} transition={{ ...reveal, delay: i * headlineStep }}>
              {line}{' '}
            </motion.span>
          ))}
        </h1>
        <motion.div className={styles.heroSide} initial={revealFrom} animate={shown} transition={{ ...reveal, delay: 2 * headlineStep }}>
          <p>{hero.lead}</p>
          <div className={styles.buttons}>
            <InstallButton tone="accent" block />
            <PressLink href="#how-it-works" className={`${styles.outlineButton} ${styles.large} ${styles.blockMobile}`}>
              See how it works
            </PressLink>
          </div>
        </motion.div>
        <motion.p className={styles.people} initial={revealFrom} animate={shown} transition={{ ...reveal, delay: 3 * headlineStep }}>
          <span className={styles.avatars} aria-hidden>
            {hero.avatars.map((src) => (
              <Image key={src} src={src} alt="" width={32} height={32} className={styles.avatar} />
            ))}
          </span>
          {hero.people}
        </motion.p>
        <motion.div className={styles.stage} initial={windowFrom} animate={shown} transition={{ ...reveal, delay: 4 * headlineStep }}>
          <div className={styles.glass}>
            <div className={styles.window}>
              <div className={styles.windowBar} aria-hidden>
                <span className={styles.dot} />
                <span className={styles.dot} />
                <span className={styles.dot} />
                <span className={styles.address} />
              </div>
              <Image src="/landing/window-home.webp" alt="Dredda's Home screen on a computer: an account balance of 600 000 FCFA across four wallets, 412 000 of it spendable" width={2080} height={1125} priority sizes="(min-width: 1280px) 1040px, (min-width: 640px) 90vw, 1px" />
            </div>
          </div>
          <Image src="/landing/phone-home.webp" alt="Dredda's Home screen on a phone: an account balance of 600 000 FCFA, 412 000 of it spendable" width={621} height={1302} priority sizes="(min-width: 640px) 1px, 248px" className={styles.stagePhone} />
          <FloatingCard className={styles.heroMove} icon={<ArrowLeftRight size={20} />} label="Money to move" value="26 000 FCFA" note="Move it by Wed 30 Dec" />
          <FloatingCard className={styles.heroPaid} from="right" offset={2} tone="red" icon={<Check size={20} />} label="Electricity paid" value="12 000 FCFA" note="From MTN Mobile Money" shortOnPhone />
        </motion.div>
      </div>
    </section>
  );
}

export function Places() {
  return (
    <section className={`container ${styles.places}`} aria-label={places.title}>
      <Reveal>
        <p className="text-body-sm text-muted">{places.title}</p>
        <ul className={styles.chips}>
          {places.items.map(({ icon: Icon, label }) => (
            <li key={label} className={styles.chip}>
              <Icon size={18} aria-hidden className={styles.red} />
              {label}
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}
