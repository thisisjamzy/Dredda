'use client';
// Notifications, live (Dreda's users/{uid}/notifications and
// settings/notifications) or the sample in preview, where every action
// changes only what is on screen.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getDoc, orderBy, query, limit } from 'firebase/firestore';
import { incomePrompts } from '@/src/core/shared/budget/automation';
import { useFirestoreCollection, useFirestoreDoc } from '@/src/core/shared/firestore/hooks';
import { notificationPrefsRef, notificationsRef } from '@/src/core/shared/firestore/refs';
import { fromStored } from '@/src/core/shared/firestore/storedDates';
import { applyNotificationWrites, markNotificationsRead, saveNotificationPrefs, snoozeNotifications } from '@/src/core/shared/firestore/notificationWrites';
import { DEFAULT_PREFS, notificationId, type NotificationPrefs, type NotificationType, type StoredNotification } from '@/src/core/shared/notifications/types';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import { amount } from '../model/format';
import { importFinishedDraft, MAX_NOTIFICATIONS, notificationDrafts, notificationWrites, showing, snoozeUntil, type NotificationInputs } from '../model/notifications';
import { forecastView } from '../model/forecast';
import { useHome } from './useHome';
import { usePayments } from './usePayments';
import { useForecast } from './useForecast';
import { sampleNotifications } from './sampleNotifications';

export interface NotificationInbox {
  loading: boolean;
  preview: boolean;
  now: Date;
  /** Shown now, newest first. */
  list: StoredNotification[];
  unread: number;
  prefs: NotificationPrefs;
  markRead: (ids: string[]) => void;
  snooze: (id: string, choice: 'tomorrow' | 'week') => void;
  setMuted: (types: NotificationType[], muted: boolean) => void;
}

const SAMPLE_NOW = new Date(2026, 11, 15, 10);

const fromDoc = (d: Record<string, unknown>) => fromStored(d) as StoredNotification;

export function useNotificationInbox(): NotificationInbox {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const [today] = useState(() => new Date());
  // The sample's day is Tue 15 Dec 2026, as on every other sample page.
  const now = preview ? SAMPLE_NOW : today;
  // A few more than the limit, so a stray extra (written before it) is still seen and cleared.
  const { data, loading } = useFirestoreCollection<Record<string, unknown>>(useMemo(() => (uid ? query(notificationsRef(uid), orderBy('updatedAt', 'desc'), limit(MAX_NOTIFICATIONS * 4)) : null), [uid]));
  const { data: prefsDoc, loading: prefsLoading } = useFirestoreDoc<Partial<NotificationPrefs>>(useMemo(() => (uid ? notificationPrefsRef(uid) : null), [uid]));

  // Preview: the sample, changed in memory only.
  const [sample, setSample] = useState<StoredNotification[] | null>(null);
  const [samplePrefs, setSamplePrefs] = useState<NotificationPrefs>(DEFAULT_PREFS);
  const list = preview ? (sample ?? sampleNotifications(now)) : data.map(fromDoc);
  const prefs: NotificationPrefs = preview ? samplePrefs : { ...DEFAULT_PREFS, ...(prefsDoc ?? {}) };

  const change = useCallback(
    (ids: string[], patch: Partial<StoredNotification>) => setSample((s) => (s ?? sampleNotifications(now)).map((n) => (ids.includes(n.id) ? { ...n, ...patch } : n))),
    [now],
  );

  const markRead = useCallback(
    (ids: string[]) => {
      if (!ids.length) return;
      if (preview) change(ids, { readAt: new Date() });
      else if (uid) void markNotificationsRead(uid, ids).catch((e) => console.error('[notifications] mark read failed', e));
    },
    [preview, uid, change],
  );
  const snooze = useCallback(
    (id: string, choice: 'tomorrow' | 'week') => {
      const until = snoozeUntil(choice, new Date());
      if (preview) change([id], { snoozedUntil: until, readAt: new Date() });
      else if (uid) void snoozeNotifications(uid, [id], until).catch((e) => console.error('[notifications] snooze failed', e));
    },
    [preview, uid, change],
  );
  const setMuted = useCallback(
    (types: NotificationType[], muted: boolean) => {
      const next = muted ? [...new Set([...prefs.muted, ...types])] : prefs.muted.filter((t) => !types.includes(t));
      if (preview) setSamplePrefs((p) => ({ ...p, muted: next }));
      else if (uid) void saveNotificationPrefs(uid, { muted: next }).catch((e) => console.error('[notifications] mute failed', e));
    },
    [preview, uid, prefs.muted],
  );

  const shown = useMemo(() => showing(list, now).filter((n) => !prefs.muted.includes(n.type)), [list, now, prefs.muted]);
  return {
    loading: preview === null || (!preview && (loading || prefsLoading)),
    preview: preview === true,
    now,
    list: shown,
    unread: shown.filter((n) => !n.readAt).length,
    prefs,
    markRead,
    snooze,
    setMuted,
  };
}

/**
 * Keeps the stored notifications in step with the money while the app is
 * open: at most MAX_NOTIFICATIONS, written only when something changed.
 * Does nothing in preview.
 */
export function useNotificationsRunner(): void {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const home = useHome();
  const month = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, []);
  const pay = usePayments(uid ? month : null);
  const forecast = useForecast();
  const { data, loading } = useFirestoreCollection<Record<string, unknown>>(useMemo(() => (uid ? query(notificationsRef(uid), orderBy('updatedAt', 'desc'), limit(MAX_NOTIFICATIONS * 4)) : null), [uid]));
  const { data: prefsDoc, loading: prefsLoading } = useFirestoreDoc<Partial<NotificationPrefs>>(useMemo(() => (uid ? notificationPrefsRef(uid) : null), [uid]));

  const drafts = useMemo(() => {
    if (!uid || home.loading || pay.loading || forecast.loading || pay.failed || forecast.failed) return null;
    const view = forecast.input.months.length ? forecastView(forecast.input) : null;
    const first = view?.months.find((m) => m.below);
    const walletName = (id: string | null) => pay.walletName(id);
    const inputs: NotificationInputs = {
      now: new Date(),
      payments: pay.payments.filter((p) => !p.paid).map((p) => ({ key: p.key, kind: p.kind, name: p.name, date: p.date, amount: p.amount, overdue: p.overdue, walletId: p.walletId, bucketId: p.bucketId, itemId: p.itemId, debtId: p.debtId })),
      short: home.move ? { toId: home.move.toId, fromId: home.move.fromId, amount: home.move.amount, by: home.move.by, bills: home.payments.filter((p) => p.accountId === home.move!.toId).length } : null,
      lastEntry: home.recent[0]?.date ?? null,
      belowCushion: first ? { month: first.word, lowest: first.lowest, belowZero: first.left < 0 } : null,
      lateIncome: incomePrompts(pay.budget.budget, new Date()).map((i) => ({ key: i.key, name: i.name, due: i.due!, amount: Math.max(0, i.planned - i.actual), walletId: i.accountId, bucketId: i.bucketId, itemId: i.itemId })),
      walletName,
      money: amount,
    };
    return notificationDrafts(inputs);
  }, [uid, home, pay, forecast]);

  const writing = useRef(false);
  useEffect(() => {
    if (!uid || !drafts || loading || prefsLoading || writing.current) return;
    const muted = (prefsDoc?.muted ?? []) as NotificationType[];
    const writes = notificationWrites(data.map(fromDoc), drafts, muted, new Date());
    if (!writes.length) return;
    writing.current = true;
    applyNotificationWrites(uid, writes)
      .catch((e) => console.error('[notifications] writing failed', e))
      .finally(() => {
        writing.current = false;
      });
  }, [uid, drafts, data, loading, prefsLoading, prefsDoc]);
}

/** After an import: one "Import finished" message, unless that kind is muted.
 *  Read once here so the import page needs no listener of its own. */
export async function notifyImportFinished(uid: string, batchId: string, added: number): Promise<void> {
  const prefs = await getDoc(notificationPrefsRef(uid));
  if (((prefs.data()?.muted ?? []) as NotificationType[]).includes('import_finished')) return;
  const now = new Date();
  const d = importFinishedDraft(batchId, added, now);
  const id = notificationId(d.groupKey);
  await applyNotificationWrites(uid, [{ op: 'create', id, data: { ...d, id, createdAt: now, updatedAt: now, readAt: null, resolvedAt: null, snoozedUntil: null, archivedAt: null } }]);
}

/** Undo of an import: its message goes with it. */
export async function forgetImportMessage(uid: string, batchId: string): Promise<void> {
  await applyNotificationWrites(uid, [{ op: 'delete', id: notificationId(`import:${batchId}`) }]);
}
