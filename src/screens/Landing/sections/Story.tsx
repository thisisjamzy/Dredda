import Image from 'next/image';
import { Check } from 'lucide-react';
import { changes, features, steps } from '../content';
import styles from '../Landing.module.css';

export function WhatChanges() {
  return (
    <section className={`container ${styles.section}`}>
      <SectionHead title={changes.title} lead={changes.lead} />
      <div className={styles.changes}>
        {changes.items.map((c) => (
          <article key={c.title} className={styles.change}>
            <div className={styles.changePhoto}>
              <Image src={c.photo} alt="" fill sizes="(min-width: 1024px) 400px, 100vw" className={styles.cover} />
            </div>
            <p className={styles.figure}>{c.figure}</p>
            <p className="text-body-sm text-muted">{c.caption}</p>
            <h3 className={styles.changeTitle}>{c.title}</h3>
            <p className={styles.body}>{c.text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Steps() {
  return (
    <section id="how-it-works" className={`container ${styles.section}`}>
      <SectionHead title={steps.title} lead={steps.lead} />
      <ol className={styles.steps}>
        {steps.items.map((s, i) => (
          <li key={s.title} className={styles.step}>
            <Image src={s.image} alt="" width={414} height={868} className={styles.stepPhone} sizes="(min-width: 1024px) 230px, 60vw" />
            <div className={styles.stepText}>
              <span className={styles.stepNumber}>{i + 1}</span>
              <div>
                <h3 className={styles.itemTitle}>{s.title}</h3>
                <p className="text-body-sm text-muted">{s.text}</p>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Features() {
  return (
    <section id="features" className={`container ${styles.section}`}>
      <SectionHead title={features.title} lead={features.lead} />
      <div className={styles.features}>
        {features.items.map(({ key, icon: Icon, tag, title, lead, points, screen }, i) => (
          <article key={key} className={`${styles.feature} ${i % 2 ? styles.featureFlip : ''}`}>
            <div className={styles.featureText}>
              <p className={styles.featureTag}>
                <span className={styles.iconCircle}>
                  <Icon size={20} aria-hidden />
                </span>
                {tag}
              </p>
              <h3 className={styles.h3}>{title}</h3>
              <p className={styles.lead}>{lead}</p>
              <ul className={styles.checks}>
                {points.map((p) => (
                  <li key={p}>
                    <Check size={20} aria-hidden className={styles.check} />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <picture className={styles.featureArt}>
              <source media="(min-width: 640px)" srcSet={`/landing/feature-${key}.webp`} />
              <img src={`/landing/feature-${key}-phone.webp`} alt={`${screen} in Dredda`} loading="lazy" className={styles.featureImage} />
            </picture>
          </article>
        ))}
      </div>
    </section>
  );
}

export function SectionHead({ title, lead, id }: { title: string; lead?: string; id?: string }) {
  return (
    <div className={styles.sectionHead}>
      <h2 id={id} className={styles.h2}>
        {title}
      </h2>
      {lead && <p className={styles.lead}>{lead}</p>}
    </div>
  );
}
