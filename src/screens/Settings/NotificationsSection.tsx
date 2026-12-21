'use client';

import { MAX_NOTIFICATIONS, MUTE_GROUPS, useNotificationInbox } from '@/src/entities/Money';
import { Switch } from '@/src/shared/ui';
import styles from './Settings.module.css';

const NOTES: Record<string, string> = {
  'bill reminders': 'A few days before a payment is due, and once it is late.',
  'debt reminders': 'When a repayment is due or late.',
  'short wallet warnings': 'When a wallet will not cover the bills paid from it.',
  'forecast warnings': 'When the forecast drops below your cushion or below zero.',
  'reminders to count your wallets': 'When nothing has been added for a few days.',
  'late income reminders': 'When money you expect, such as shop sales, has not come in on its day.',
  'import messages': 'When an import from a file has finished.',
};

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Notifications: which kinds Dredda tells you about. Turning one off stops new ones. */
export function NotificationsSection() {
  const inbox = useNotificationInbox();
  return (
    <div className={styles.form}>
      <p className={styles.caption}>Dredda keeps your {MAX_NOTIFICATIONS} most important notifications, the most urgent first. Turn off what you do not need.</p>
      <div className={styles.switches}>
        {MUTE_GROUPS.map((g) => (
          <Switch
            key={g.label}
            checked={!g.types.some((t) => inbox.prefs.muted.includes(t))}
            disabled={inbox.loading}
            onChange={(on) => inbox.setMuted(g.types, !on)}
            label={
              <span className={styles.listLabel}>
                <span>{upper(g.label)}</span>
                <span className={styles.caption}>{NOTES[g.label]}</span>
              </span>
            }
          />
        ))}
      </div>
    </div>
  );
}
