import { Reveal } from './Reveal';
import styles from '../Landing.module.css';

export function SectionHead({ title, lead, centred = false }: { title: string; lead?: string; centred?: boolean }) {
  return (
    <Reveal className={`${styles.head} ${centred ? styles.headCentred : ''}`}>
      <h2 className={styles.h2}>{title}</h2>
      {lead && <p className={styles.lead}>{lead}</p>}
    </Reveal>
  );
}
