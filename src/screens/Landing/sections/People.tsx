'use client';

import Image from 'next/image';
import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDownToLine, ArrowLeft, ArrowRight, EyeOff, Lock } from 'lucide-react';
import { photoZoom, reveal } from '@/src/shared/motion/tokens';
import { PressButton } from '@/src/shared/ui';
import { control, figures, quotes, steps, who } from '../content';
import { ArrowLink, CountUp, FloatingCard, Reveal, SectionHead } from '../parts';
import styles from '../Landing.module.css';

export function WhoFor() {
  return (
    <section id="who-it-is-for" className={`container ${styles.section} ${styles.who}`}>
      <Reveal className={styles.whoHead}>
        <h2 className={styles.h2}>
          {who.title[0]} <span className={styles.highlight}>{who.title[1]}</span>
        </h2>
        <p className={styles.lead}>{who.lead}</p>
      </Reveal>
      <ul className={styles.people4}>
        {who.people.map((p, i) => (
          <Reveal as="li" key={p.title} index={i} className={styles.person}>
            <motion.div className={styles.personPhoto} initial={false} whileHover={photoZoom} transition={reveal}>
              <Image src={p.photo} alt="" fill sizes="(min-width: 1280px) 440px, (min-width: 640px) 50vw, 270px" className={styles.cover} />
            </motion.div>
            <div className={styles.personWords}>
              <h3 className={styles.personTitle}>{p.title}</h3>
              <p className="text-body-sm">{p.text}</p>
              <ArrowLink href={p.href} label="Read more" about={p.title} tone={i % 2 ? 'white' : 'black'} wide />
            </div>
            <span className={styles.personNumber} aria-hidden>
              {i + 1}
            </span>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}

export function Steps() {
  return (
    <section id="how-it-works" className={`container ${styles.section} ${styles.split}`}>
      <div className={styles.splitWords}>
        <SectionHead title={steps.title} lead={steps.lead} />
        <ol className={styles.steps}>
          {steps.items.map((s, i) => (
            <Reveal as="li" key={s.title} index={i} className={styles.step}>
              <span className={`${styles.stepNumber} ${i ? '' : styles.stepFirst}`} aria-hidden>
                {i + 1}
              </span>
              <div>
                <h3 className={styles.stepTitle}>{s.title}</h3>
                <p className="text-muted">{s.text}</p>
              </div>
            </Reveal>
          ))}
        </ol>
      </div>
      <Reveal className={styles.panel}>
        <div className={styles.panelArt}>
          <Reveal kind="phone" className={styles.phone}>
            <Image src="/landing/phone-welcome.webp" alt="Dredda's Welcome screen, with a button to create an account" width={621} height={1302} sizes="248px" />
            <FloatingCard className={styles.phoneFloat} tone="black" icon={<Lock size={20} />} label="PIN set" value="Only you can open it" />
          </Reveal>
        </div>
      </Reveal>
    </section>
  );
}

export function Control() {
  return (
    <section className={`container ${styles.section} ${styles.split}`}>
      <div className={styles.splitWords}>
        <SectionHead title={control.title} />
        <ul className={styles.points}>
          {control.points.map(({ icon: Icon, tone, title, text }, i) => (
            <Reveal as="li" key={title} index={i} className={`${styles.point} ${styles[tone]}`}>
              <span className={styles.pointIcon}>
                <Icon size={24} aria-hidden />
              </span>
              <div>
                <h3 className={styles.pointTitle}>{title}</h3>
                <p className="text-body-sm text-muted">{text}</p>
              </div>
            </Reveal>
          ))}
        </ul>
      </div>
      <Reveal className={styles.controlPhoto}>
        <Image src={control.photo} alt="A smiling person at a laptop in a café" fill sizes="(min-width: 1024px) 560px, 100vw" className={styles.cover} />
        <FloatingCard className={styles.exportFloat} from="right" tone="ivory" icon={<ArrowDownToLine size={20} />} label="Your records" value="Export to CSV" />
        <FloatingCard className={styles.hideFloat} offset={2}>
          <span className={styles.hideRow}>
            <EyeOff size={24} />
            <strong>Hide amounts</strong>
            <span className={styles.fakeSwitch}>
              <span />
            </span>
          </span>
        </FloatingCard>
      </Reveal>
    </section>
  );
}

/** Shows nothing until there is a quote that may be shown (content.ts). */
export function Quotes() {
  const [at, setAt] = useState(0);
  const { items } = quotes;
  const quote = items[at];
  if (!quote) return null;
  const turn = (by: number) => setAt((at + by + items.length) % items.length);
  return (
    <section className={`container ${styles.section}`}>
      <SectionHead title={quotes.title} centred />
      <Reveal className={styles.quotes}>
        <div className={styles.quotePhoto}>
          <Image src={quote.photo} alt="" fill sizes="(min-width: 1024px) 380px, 100vw" className={styles.cover} />
        </div>
        <figure className={styles.quote}>
          <span className={styles.quoteMark} aria-hidden>
            “
          </span>
          <blockquote className={styles.quoteText}>{quote.text}</blockquote>
          <div className={styles.quoteFoot}>
            <figcaption>
              <span className={styles.quoteName}>{quote.name}</span>
              <span className="text-caption">{quote.placeholder ? `${quote.role} (made up, not shown on the live site)` : quote.role}</span>
            </figcaption>
            {items.length > 1 && (
              <div className={styles.quoteButtons}>
                <PressButton className={styles.quoteBack} aria-label="Previous quote" onClick={() => turn(-1)}>
                  <ArrowLeft size={18} aria-hidden />
                </PressButton>
                <PressButton className={styles.quoteNext} aria-label="Next quote" onClick={() => turn(1)}>
                  <ArrowRight size={18} aria-hidden />
                </PressButton>
              </div>
            )}
          </div>
        </figure>
      </Reveal>
    </section>
  );
}

export function Figures() {
  return (
    <section className={`container ${styles.section}`} aria-label="Dredda in numbers">
      <ul className={styles.figures}>
        {figures.map((f, i) => (
          <Reveal as="li" key={f.unit} index={i} className={`${styles.figure} ${f.dark ? styles.figureDark : ''}`}>
            <p>
              <span className={styles.figureValue}>
                <CountUp value={f.value} />
              </span>{' '}
              <span className={styles.figureUnit}>{f.unit}</span>
            </p>
            <p className={styles.figureText}>{f.text}</p>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}
