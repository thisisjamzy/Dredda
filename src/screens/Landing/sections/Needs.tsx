import Image from 'next/image';
import { ArrowLeftRight, Calendar, Check, ChevronRight, Users } from 'lucide-react';
import { needs } from '../content';
import { Reveal, SectionHead } from '../parts';
import styles from '../Landing.module.css';

export function Needs() {
  return (
    <section className={`container ${styles.section}`}>
      <SectionHead title={needs.title} lead={needs.lead} centred />
      <div className={styles.needs}>
        <Reveal as="article" className={styles.need}>
          <ArrowLeftRight size={26} aria-hidden className={styles.red} />
          <h3 className={styles.needTitle}>{needs.move.title}</h3>
          <p className={styles.needText}>{needs.move.text}</p>
          <div className={styles.preview} role="img" aria-label="Moving 26 000 from Everyday to MTN Mobile Money, for bills of 71 000 due by Wed 30 Dec">
            <span className="text-caption text-muted">From</span>
            <span className={styles.field}>
              <span>Everyday</span>
              <span>26 000</span>
            </span>
            <span className="text-caption text-muted">To</span>
            <span className={styles.field}>
              <span>MTN Mobile Money</span>
              <ChevronRight size={18} className="text-muted" />
            </span>
            <span className={styles.previewRow}>
              <span className="text-caption text-muted">Bills due by Wed 30 Dec</span>
              <span>71 000</span>
            </span>
            <span className={styles.previewButton}>Move money</span>
          </div>
        </Reveal>

        <Reveal as="article" index={1} className={`${styles.need} ${styles.needPhoto}`}>
          <Image src={needs.fcfa.photo} alt="" fill sizes="(min-width: 1024px) 384px, 100vw" className={styles.cover} />
          <Users size={26} aria-hidden className={styles.above} />
          <h3 className={`${styles.needTitle} ${styles.above}`}>{needs.fcfa.title}</h3>
          <p className={`${styles.needText} ${styles.above}`}>{needs.fcfa.text}</p>
        </Reveal>

        <Reveal as="article" index={2} className={styles.need}>
          <Calendar size={26} aria-hidden className={styles.red} />
          <h3 className={styles.needTitle}>{needs.bills.title}</h3>
          <p className={styles.needText}>{needs.bills.text}</p>
          <div className={styles.preview} role="img" aria-label="Electricity recorded as paid: 12 000 FCFA from MTN Mobile Money on Fri 18 Dec 2026, with 33 000 FCFA left">
            <span className={styles.bigCheck}>
              <Check size={22} />
            </span>
            <span className={styles.paidWords}>
              <strong>Payment recorded</strong>
              <span className="text-caption text-muted">Electricity, from MTN Mobile Money</span>
            </span>
            {[
              ['Date', 'Fri 18 Dec 2026'],
              ['Amount', '12 000 FCFA'],
              ['Left in wallet', '33 000 FCFA'],
            ].map(([k, v]) => (
              <span key={k} className={styles.previewRow}>
                <span className="text-muted">{k}</span>
                <span>{v}</span>
              </span>
            ))}
            <span className={`${styles.previewButton} ${styles.previewQuiet}`}>See the calendar</span>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
