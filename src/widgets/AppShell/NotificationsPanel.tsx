'use client';

// The notifications panel (design: Settings, sections 5 and 9): at the top
// right over the page from 640 up, the whole screen on phones. Each one
// says what happened and offers the step that deals with it; its menu
// snoozes it or mutes its kind.

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownLeft, ArrowLeft, ArrowLeftRight, BellOff, Calendar, Clock, Ellipsis, FileCheck, HandCoins, SlidersHorizontal, TrendingUp, WalletCards, type LucideIcon } from 'lucide-react';
import { muteGroupOf, stampWords, type NotificationInbox } from '@/src/entities/Money';
import type { NotificationAction, NotificationType, StoredNotification } from '@/src/core/shared/notifications/types';
import { AnchoredMenu, PressButton, PressLink } from '@/src/shared/ui';
import { exit, snap } from '@/src/shared/motion/tokens';
import styles from './Notifications.module.css';
import { useLatest } from '@/src/shared/lib/useLatest';
import { useScrollLock } from '@/src/shared/lib/useScrollLock';

const ICON: Partial<Record<NotificationType, LucideIcon>> = {
  payment_due_soon: Calendar,
  payment_overdue: Calendar,
  debt_payment_due: HandCoins,
  debt_payment_late: HandCoins,
  must_haves_short: ArrowLeftRight,
  forecast_below_cushion: TrendingUp,
  forecast_below_zero: TrendingUp,
  reconcile_mismatch: WalletCards,
  income_late: ArrowDownLeft,
  import_finished: FileCheck,
};

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

type Props = { open: boolean; onClose: () => void; inbox: NotificationInbox };

export function NotificationsPanel({ open, onClose, inbox }: Props) {
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  const close = useLatest(onClose);
  useScrollLock(open);

  // Only when it opens and closes, not on every re-render.
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>('h2')?.focus();
    const onKey = (e: KeyboardEvent) => {
      // A row's menu closes first.
      if (e.key === 'Escape' && !box.current?.querySelector('[role="menu"]')) close.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus();
    };
  }, [open, close]);

  if (typeof document === 'undefined') return null;
  const today = startOfDay(inbox.now);
  const groups = [
    { label: 'Today', items: inbox.list.filter((n) => startOfDay(n.updatedAt) === today) },
    { label: 'Earlier', items: inbox.list.filter((n) => startOfDay(n.updatedAt) !== today) },
  ].filter((g) => g.items.length);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className={styles.layer}>
          <motion.div className={styles.scrim} onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: exit }} transition={snap} />
          <motion.div
            ref={box}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className={styles.panel}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8, transition: exit }}
            transition={snap}
          >
            <div className={styles.head}>
              <PressButton className={styles.back} aria-label="Back" onClick={onClose}>
                <ArrowLeft size={20} aria-hidden />
              </PressButton>
              <h2 id={titleId} className={styles.title} tabIndex={-1}>
                Notifications
              </h2>
              {inbox.unread > 0 && (
                <button type="button" className={styles.markAll} onClick={() => inbox.markRead(inbox.list.filter((n) => !n.readAt).map((n) => n.id))}>
                  Mark all as read
                </button>
              )}
              <PressLink href="/settings/notifications" className={styles.settings} aria-label="Notification settings" title="Notification settings" onClick={onClose}>
                <SlidersHorizontal size={20} aria-hidden />
              </PressLink>
            </div>
            <div className={styles.body}>
              {inbox.loading ? (
                <p className={styles.empty}>Reading your notifications...</p>
              ) : groups.length === 0 ? (
                <div className={styles.empty}>
                  <p className={styles.emptyTitle}>You are all caught up</p>
                  <p>Dredda tells you here when a payment is due, a wallet runs short or the forecast dips.</p>
                </div>
              ) : (
                groups.map((g) => (
                  <section key={g.label} aria-label={g.label}>
                    <h3 className={styles.group}>{g.label}</h3>
                    <ul className={styles.list}>
                      {g.items.map((n) => (
                        <Row key={n.id} n={n} inbox={inbox} onClose={onClose} />
                      ))}
                    </ul>
                  </section>
                ))
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function Row({ n, inbox, onClose }: { n: StoredNotification; inbox: NotificationInbox; onClose: () => void }) {
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const Icon = ICON[n.type] ?? Calendar;
  const mute = muteGroupOf(n.type);
  const go = (a: NotificationAction) => {
    if (!n.readAt) inbox.markRead([n.id]);
    onClose();
    if (a.route) router.push(a.route);
  };
  const actions = [n.primaryAction, ...n.secondaryActions].filter((a): a is NotificationAction => Boolean(a?.route));
  return (
    <li className={styles.row}>
      <span className={styles.icon} aria-hidden>
        <Icon size={20} />
      </span>
      <div className={styles.text}>
        <p className={styles.rowTitle}>
          {n.title}
          {!n.readAt && <span className="visually-hidden">, unread</span>}
        </p>
        <p className={styles.rowBody}>{n.body}</p>
      </div>
      <div className={styles.side}>
        <span className={styles.stamp}>
          <time dateTime={n.updatedAt.toISOString()}>{stampWords(n.updatedAt, inbox.now)}</time>
          {!n.readAt && <span className={styles.dot} aria-hidden />}
        </span>
        <div className={styles.menuWrap}>
          <PressButton className={styles.more} aria-label={`More for ${n.title}`} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((o) => !o)}>
            <Ellipsis size={18} aria-hidden />
          </PressButton>
          <AnchoredMenu open={menu} onClose={() => setMenu(false)} align="end" label={`More for ${n.title}`} className={styles.menu}>
            <MenuItem icon={Clock} label="Snooze until tomorrow" onPick={() => (setMenu(false), inbox.snooze(n.id, 'tomorrow'))} />
            <MenuItem icon={Clock} label="Snooze for a week" onPick={() => (setMenu(false), inbox.snooze(n.id, 'week'))} />
            <MenuItem icon={BellOff} label={`Mute ${mute.label}`} note="You can turn them on in Settings" onPick={() => (setMenu(false), inbox.setMuted(mute.types, true))} />
          </AnchoredMenu>
        </div>
      </div>
      {actions.length > 0 && (
        <div className={styles.actions}>
          {actions.map((a, i) => (
            <button key={a.label} type="button" className={i === 0 ? styles.primary : styles.secondary} onClick={() => go(a)}>
              {a.label}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}

function MenuItem({ icon: Icon, label, note, onPick }: { icon: LucideIcon; label: string; note?: string; onPick: () => void }) {
  return (
    <button type="button" role="menuitem" className={styles.menuItem} onClick={onPick}>
      <Icon size={20} aria-hidden />
      <span>
        <span className={styles.menuLabel}>{label}</span>
        {note && <span className={styles.menuNote}>{note}</span>}
      </span>
    </button>
  );
}
