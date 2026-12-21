'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Heart } from 'lucide-react';
import { checkInTitle, dueCheckIn, readCheckIns, snoozeCheckIn, type CheckIn } from '@/src/entities/CheckIn';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import { Button, Dialog } from '@/src/shared/ui';
import styles from './Home.module.css';

const SAMPLE: CheckIn = { id: 'sample-month3', kind: 'month3', version: 'v1', dueAt: new Date(2026, 11, 15), status: 'due', assignedBy: 'schedule' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Check-in due (build brief D2): over Home once a check-in's day has come.
 *  Not now puts it off for three days. In ?preview it shows with &checkin. */
export function CheckInDue() {
  const router = useRouter();
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const [due, setDue] = useState<{ checkIn: CheckIn; since: Date | null } | null>(null);

  useEffect(() => {
    let live = true;
    if (preview) {
      if (!new URLSearchParams(window.location.search).has('checkin')) return;
      const frame = requestAnimationFrame(() => setDue({ checkIn: SAMPLE, since: new Date(2026, 11, 15) }));
      return () => cancelAnimationFrame(frame);
    }
    if (!uid) return;
    readCheckIns(uid)
      .then((all) => {
        const c = dueCheckIn(all, new Date());
        const start = all.find((x) => x.kind === 'start' && x.status === 'done');
        if (live && c) setDue({ checkIn: c, since: start?.doneAt ?? null });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [preview, uid]);

  if (!due) return null;
  const close = () => setDue(null);
  const later = due.checkIn.kind !== 'start' && due.since;
  return (
    <Dialog open onClose={close} title={checkInTitle(due.checkIn)} header={false}>
      <div className={styles.checkIn}>
        <span className={styles.checkInIcon} aria-hidden>
          <Heart size={18} />
        </span>
        <h2 className={styles.checkInTitle}>{checkInTitle(due.checkIn)}</h2>
        <p className={styles.checkInLead}>
          8 questions, about 2 minutes. {later ? `See how your money habits have changed since ${MONTHS[due.since!.getMonth()]}.` : 'There are no right answers.'}
        </p>
        <div className={styles.checkInActions}>
          <Button
            variant="outline"
            onClick={async () => {
              if (uid) await snoozeCheckIn(uid, due.checkIn, new Date()).catch(() => undefined);
              close();
            }}
          >
            Not now
          </Button>
          <Button onClick={() => router.push(preview ? '/check-in?preview' : `/check-in?id=${encodeURIComponent(due.checkIn.id)}`)}>Start</Button>
        </div>
      </div>
    </Dialog>
  );
}
