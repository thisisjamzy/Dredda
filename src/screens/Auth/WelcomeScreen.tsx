import Image from 'next/image';
import Link from 'next/link';
import { ButtonLink } from '@/src/shared/ui';
import styles from './Welcome.module.css';

/** The first screen of the app: create an account or sign in. */
export function WelcomeScreen() {
  return (
    <main className={styles.page}>
      <span className={styles.statusStrip} aria-hidden />
      <div className={`container ${styles.inner}`}>
        <Link href="/" aria-label="Dredda" className={styles.logo}>
          <Image src="/brand/dredda-logo-white.svg" alt="" width={180} height={40} priority />
        </Link>
        <div className={styles.art}>
          <Image src="/login/welcome-coins.webp" alt="Two smiling people, each in one half of the Dredda coin" width={780} height={858} priority sizes="(min-width: 1024px) 624px, 80vw" className={styles.coins} />
        </div>
        <div className={styles.text}>
          <h1 className={styles.title}>Big plans need action.</h1>
          <p className={styles.lead}>We help you track every expense, so there&apos;s more left for the things you&apos;re planning.</p>
          <div className={styles.buttons}>
            <ButtonLink href="/sign-up" variant="light">
              Create Account Now
            </ButtonLink>
            <ButtonLink href="/sign-in" variant="ghostLight">
              I have an account
            </ButtonLink>
          </div>
        </div>
      </div>
    </main>
  );
}
