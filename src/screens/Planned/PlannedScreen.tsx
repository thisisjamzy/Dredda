import { PageHeader } from '@/src/widgets/PageHeader';
import styles from './PlannedScreen.module.css';

/** A page whose screen is not built yet: its heading and one plain line,
 *  so every link in the navigation lands somewhere real. */
export function PlannedScreen({ title }: { title: string }) {
  return (
    <div className="container">
      <PageHeader title={title} />
      <p className={`text-lead text-muted ${styles.note}`}>This page is being built.</p>
    </div>
  );
}
