import Image from 'next/image';
import { MonitorSmartphone, Smartphone, TabletSmartphone } from 'lucide-react';
import { InstallButton } from '@/src/features/InstallApp';
import { install, pace, who } from '../content';
import { SectionHead } from './Story';
import styles from '../Landing.module.css';

const deviceIcons = { android: Smartphone, iphone: TabletSmartphone, computer: MonitorSmartphone } as const;

export function PaceBand() {
  return (
    <section className={styles.band}>
      <Image src={pace.photo} alt="A shopkeeper smiling behind her counter" fill sizes="100vw" className={`${styles.cover} ${styles.bandPhoto}`} />
      <div className={styles.bandShade} />
      <div className={`container ${styles.bandInner}`}>
        <div className={styles.bandText}>
          <h2 className={styles.bandTitle}>{pace.title}</h2>
          <p>{pace.text}</p>
        </div>
      </div>
    </section>
  );
}

export function WhoFor() {
  return (
    <section id="who-it-is-for" className={`container ${styles.section}`}>
      <SectionHead title={who.title} />
      <div className={styles.who}>
        {who.items.map((p) => (
          <article key={p.title}>
            <div className={styles.whoPhoto}>
              <Image src={p.photo} alt="" fill sizes="(min-width: 1024px) 320px, (min-width: 640px) 50vw, 100vw" className={styles.cover} />
            </div>
            <h3 className={styles.itemTitle}>{p.title}</h3>
            <p className={styles.body}>{p.text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Install() {
  return (
    <section id="install" className={`container ${styles.section}`}>
      <div className={styles.installTop}>
        <div className={styles.installIntro}>
          <SectionHead title={install.title} lead={install.lead} />
          <InstallButton block />
        </div>
        <div className={styles.installPhoto}>
          <Image src={install.photo} alt="A woman smiling in a café" fill sizes="(min-width: 1024px) 560px, 100vw" className={styles.cover} />
        </div>
      </div>
      <div className={styles.devices}>
        {install.devices.map((d) => {
          const Icon = deviceIcons[d.key as keyof typeof deviceIcons];
          return (
            <div key={d.key} className={styles.device}>
              <h3 className={styles.deviceTitle}>
                <Icon size={24} aria-hidden className={styles.deviceIcon} />
                {d.title}
              </h3>
              <ol className={styles.deviceSteps}>
                {d.steps.map((s, i) => (
                  <li key={s}>
                    <span className={styles.smallNumber}>{i + 1}</span>
                    {s}
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>
    </section>
  );
}
