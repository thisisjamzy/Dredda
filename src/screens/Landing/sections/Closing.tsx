import Image from 'next/image';
import Link from 'next/link';
import { InstallButton } from '@/src/features/InstallApp';
import { PressLink } from '@/src/shared/ui';
import { footer, questions, startToday } from '../content';
import styles from '../Landing.module.css';

export function Questions() {
  return (
    <section id="questions" className={`container ${styles.section} ${styles.questions}`}>
      <div className={styles.questionsSide}>
        <h2 className={styles.h2}>{questions.title}</h2>
        <div className={styles.questionsPhoto}>
          <Image src={questions.photo} alt="" fill sizes="(min-width: 1024px) 440px, 100vw" className={styles.cover} />
        </div>
      </div>
      <dl className={styles.qa}>
        {questions.items.map((item) => (
          <div key={item.q} className={styles.qaItem}>
            <dt className={styles.itemTitle}>{item.q}</dt>
            <dd className={styles.body}>{item.a}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function StartToday() {
  return (
    <section className={styles.start}>
      <div className={`container ${styles.startInner}`}>
        <div className={styles.startText}>
          <h2 className={styles.startTitle}>{startToday.title}</h2>
          <p>{startToday.text}</p>
          <div className={styles.buttons}>
            <InstallButton tone="light" block />
            <PressLink href="/welcome" className={`${styles.outlineLight} ${styles.large} ${styles.blockMobile}`}>
              Open in browser
            </PressLink>
          </div>
        </div>
        <div className={styles.startPhoto}>
          <Image src={startToday.photo} alt="A smiling woman in a dark blazer" fill sizes="(min-width: 1024px) 420px, 100vw" className={styles.cover} />
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className={`container ${styles.footer}`}>
      <div className={styles.footerTop}>
        <Image src="/brand/dredda-logo-colour.svg" alt="Dredda" width={108} height={24} />
        <div className={styles.footerColumns}>
          {footer.map((col) => (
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
      <p className={`text-caption text-muted ${styles.copyright}`}>© 2026 Dredda</p>
    </footer>
  );
}
