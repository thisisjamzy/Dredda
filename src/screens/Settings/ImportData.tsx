'use client';

import { useState } from 'react';
import { FileSpreadsheet, PackageOpen } from 'lucide-react';
import { BringBackup } from '@/src/features/MoveRecords';
import { PressButton } from '@/src/shared/ui';
import { ImportSection } from './ImportSection';
import styles from './Settings.module.css';

type Source = 'statement' | 'backup';
const SOURCES: { id: Source; label: string; line: string; icon: typeof FileSpreadsheet }[] = [
  { id: 'statement', label: 'A bank or mobile money statement (CSV)', line: 'Entries from a spreadsheet, matched column by column.', icon: FileSpreadsheet },
  { id: 'backup', label: 'A full backup', line: 'Everything from a Dredda backup, or from the zip Dreda makes.', icon: PackageOpen },
];

/** Import data: a statement, or a full backup. */
export function ImportData() {
  const [source, setSource] = useState<Source>('statement');
  return (
    <div className={styles.form}>
      <div role="radiogroup" aria-label="What to import" className={styles.sources}>
        {SOURCES.map((s) => (
          <PressButton key={s.id} role="radio" aria-checked={source === s.id} className={`${styles.source} ${source === s.id ? styles.sourceOn : ''}`} onClick={() => setSource(s.id)}>
            <s.icon size={20} aria-hidden className={styles.redIcon} />
            <span className={styles.listLabel}>
              <span className={styles.strong}>{s.label}</span>
              <span className={styles.caption}>{s.line}</span>
            </span>
          </PressButton>
        ))}
      </div>
      {source === 'statement' ? <ImportSection /> : <BringBackup />}
    </div>
  );
}
