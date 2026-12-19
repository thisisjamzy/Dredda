import type { ReactNode } from 'react';
import styles from './PageHeader.module.css';

type Props = {
  title: string;
  /** Icon-only buttons (filter, print, add, three dots). They share the
   *  title's row on every size. */
  actions?: ReactNode;
};

/** The one main heading of a page, with its buttons on the same row. */
export function PageHeader({ title, actions }: Props) {
  return (
    <div className={styles.row}>
      <h1 className="text-h1">{title}</h1>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}
