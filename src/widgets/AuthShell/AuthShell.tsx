import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { StatusBarTint } from '@/src/shared/ui';
import styles from './AuthShell.module.css';

export type AuthPhoto = 'signin' | 'signup' | 'forgot' | 'return';

const HEADLINES: Record<AuthPhoto, string> = {
  signin: 'Show up for your money.',
  signup: 'Small entries. Big goals.',
  forgot: 'One entry closer.',
  return: 'You make the moves, and we make it count.',
};

type Props = {
  photo: AuthPhoto;
  title: string;
  lead?: ReactNode;
  /** What sits above the title on a phone: the small logo, the red dot
   *  pattern, or a red header with the title in white (PIN entry). */
  mobileTop?: 'logo' | 'pattern' | 'red';
  /** PIN screens centre everything. */
  centred?: boolean;
  /** Pinned to the bottom on a phone, under the form elsewhere. */
  footer?: ReactNode;
  children?: ReactNode;
};

/** The frame every login screen shares. Web: the photo on the left with its
 *  headline, the form on the right. Tablet: the photo fills the screen and
 *  the form sits on a pale card. Phone: the form alone. */
export function AuthShell({ photo, title, lead, mobileTop = 'pattern', centred = false, footer, children }: Props) {
  const pin = centred && photo === 'return';
  return (
    <div className={styles.page}>
      {mobileTop === 'red' && <StatusBarTint phoneOnly />}
      <aside className={styles.photo} aria-hidden>
        <picture>
          <source media="(min-width: 1024px)" srcSet={`/login/${photo}-desktop.jpg`} />
          <img src={`/login/${pin ? 'return-pin' : photo}-tablet.jpg`} alt="" className={styles.photoImage} />
        </picture>
        <div className={styles.fade} />
        <Image src="/brand/dredda-logo-white.svg" alt="" width={144} height={32} loading="eager" className={styles.photoLogo} />
        <p className={styles.headline}>{HEADLINES[photo]}</p>
      </aside>

      <main className={styles.main}>
        <div className={`${styles.card} ${centred ? styles.centred : ''}`}>
          <header className={`${styles.head} ${styles[`top-${mobileTop}`]}`}>
            {mobileTop === 'logo' && (
              <Link href="/" aria-label="Dredda" className={styles.mobileLogo}>
                <Image src="/brand/dredda-logo-colour.svg" alt="" width={72} height={16} />
              </Link>
            )}
            {mobileTop !== 'logo' && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mobileTop === 'red' ? '/login/pattern-white.svg' : '/login/pattern-red.svg'} alt="" className={styles.pattern} />
            )}
            <h1 className={styles.title}>{title}</h1>
            {lead && <p className={styles.lead}>{lead}</p>}
          </header>
          <div className={styles.body}>{children}</div>
          {footer && <div className={styles.footer}>{footer}</div>}
        </div>
      </main>
    </div>
  );
}

/** "New to Dredda? Create an account" */
export function AuthQuestion({ question, children }: { question: string; children: ReactNode }) {
  return (
    <p className={styles.question}>
      <span>{question}</span> {children}
    </p>
  );
}

/** A red text link or button, such as "Forgot Password?". */
export function AuthLink({ href, onClick, children }: { href?: string; onClick?: () => void; children: ReactNode }) {
  if (href)
    return (
      <Link href={href} className={styles.link}>
        {children}
      </Link>
    );
  return (
    <button type="button" onClick={onClick} className={styles.link}>
      {children}
    </button>
  );
}

/** A short line under the title, such as "That PIN is not right." */
export function AuthNotice({ children }: { children: ReactNode }) {
  return (
    <p className={styles.notice} role="alert">
      {children}
    </p>
  );
}
