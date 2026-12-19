import Image from 'next/image';
import Link from 'next/link';
import styles from './AppShell.module.css';

/** The full Dredda logo, black and red on white. It links home. */
export function Logo() {
  return (
    <Link href="/home" className={styles.logo} aria-label="Dredda, home">
      <Image src="/brand/dredda-logo-colour.svg" alt="" width={108} height={24} priority />
    </Link>
  );
}
