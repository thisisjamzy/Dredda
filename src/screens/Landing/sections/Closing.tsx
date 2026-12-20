'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ShoppingBasket } from 'lucide-react';
import { InstallButton } from '@/src/features/InstallApp';
import { answerOpen } from '@/src/shared/motion/tokens';
import { PressLink } from '@/src/shared/ui';
import { footer, install, questions, startToday } from '../content';
import { FloatingCard, Reveal, Rings, SectionHead } from '../parts';
import styles from '../Landing.module.css';

export function Install() {
  return (
    <section id="install" className={`${styles.section} ${styles.band}`}>
      <div className="container">
        <SectionHead title={install.title} lead={install.lead} centred />
        <ul className={styles.devices}>
          {install.devices.map(({ icon: Icon, title, text }, i) => (
            <Reveal as="li" key={title} index={i} className={styles.device}>
              <span className={styles.deviceIcon}>
                <Icon size={20} aria-hidden />
              </span>
              <div>
                <h3 className={styles.pointTitle}>{title}</h3>
                <p className="text-body-sm text-muted">{text}</p>
              </div>
            </Reveal>
          ))}
        </ul>
        <div className={styles.bandButton}>
          <InstallButton tone="accent" block />
        </div>
      </div>
    </section>
  );
}

/** One answer open at a time; the first starts open. */
export function Questions() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="questions" className={`container ${styles.section} ${styles.questions}`}>
      <SectionHead title={questions.title} />
      <ul className={styles.qa}>
        {questions.items.map((item, i) => {
          const isOpen = open === i;
          return (
            <li key={item.q} className={styles.qaItem}>
              <h3>
                <button type="button" id={`question-${i}`} className={styles.qaButton} aria-expanded={isOpen} aria-controls={`answer-${i}`} onClick={() => setOpen(isOpen ? null : i)}>
                  <span>{item.q}</span>
                  <PlusMinus open={isOpen} />
                </button>
              </h3>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    id={`answer-${i}`}
                    role="region"
                    aria-labelledby={`question-${i}`}
                    className={styles.qaAnswer}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={answerOpen}
                  >
                    <p>{item.a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** A plus whose upright folds away to leave a minus. */
function PlusMinus({ open }: { open: boolean }) {
  return (
    <span className={styles.plus} aria-hidden>
      <motion.svg width={22} height={22} viewBox="0 0 22 22" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
        <line x1={4} y1={11} x2={18} y2={11} />
        <motion.line x1={11} y1={4} x2={11} y2={18} initial={false} animate={{ scaleY: open ? 0 : 1 }} transition={answerOpen} />
      </motion.svg>
    </span>
  );
}

export function StartToday() {
  return (
    <section className={`container ${styles.start}`}>
      <Reveal className={styles.startTile}>
        <div className={styles.startArt}>
          <Rings className={styles.startRings} count={8} first={70} step={50} />
          <div className={styles.startPhone}>
            <Reveal kind="phone" className={styles.phone}>
              <Image src="/landing/phone-home.webp" alt="" width={621} height={1302} sizes="232px" />
              <FloatingCard className={styles.phoneFloat} tone="red" icon={<ShoppingBasket size={20} />} label="School fees" value="Ready by 4 Jan" />
            </Reveal>
          </div>
        </div>
        <div className={styles.startWords}>
          <h2 className={styles.h2}>{startToday.title}</h2>
          <p>{startToday.text}</p>
          <div className={styles.buttons}>
            <InstallButton tone="accent" block />
            <PressLink href="/welcome" className={`${styles.outlineButton} ${styles.large} ${styles.blockMobile}`}>
              Open in browser
            </PressLink>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

export function Footer() {
  return (
    <footer className={styles.footer}>
      <div className="container">
        <div className={styles.footerTop}>
          <Image src="/brand/dredda-logo-white.svg" alt="Dredda" width={117} height={26} />
          <div className={styles.footerColumns}>
            {footer.columns.map((col) => (
              <div key={col.title}>
                <p className={styles.footerHead}>{col.title}</p>
                <ul>
                  {col.links.map((l) => (
                    <li key={l.label}>
                      {l.href.startsWith('#') ? (
                        <a href={l.href} className={styles.footerLink}>
                          {l.label}
                        </a>
                      ) : (
                        <Link href={l.href} className={styles.footerLink}>
                          {l.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className={styles.footerFoot}>
          <p className="text-caption">{footer.note}</p>
          <p className={`text-caption ${styles.footerSoft}`}>{footer.copyright}</p>
        </div>
      </div>
    </footer>
  );
}
