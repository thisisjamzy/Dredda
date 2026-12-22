import type { ReactNode } from 'react';
import { Clock } from 'lucide-react';
import { formStyles } from '@/src/entities/Money';

/** Something that is not here yet, in a quiet box. */
export function ClockNote({ children }: { children: ReactNode }) {
  return (
    <div className={formStyles.info}>
      <Clock size={18} aria-hidden />
      <div>{children}</div>
    </div>
  );
}
