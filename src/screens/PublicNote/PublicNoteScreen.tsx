import Image from 'next/image';
import Link from 'next/link';
import styles from './PublicNoteScreen.module.css';

/** A short public page (privacy, terms, contact) whose words are still
 *  being written. It links back to the landing page. */
export function PublicNoteScreen({ title, text }: { title: string; text: string }) {
  return (
    <div className={`container ${styles.page}`}>
      <Link href="/" aria-label="Dredda, back to the start">
        <Image src="/brand/dredda-logo-colour.svg" alt="" width={108} height={24} />
      </Link>
      <h1 className="text-h1">{title}</h1>
      <p className="text-lead text-muted">{text}</p>
    </div>
  );
}
