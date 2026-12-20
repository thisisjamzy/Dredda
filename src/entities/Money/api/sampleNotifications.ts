// The sample notifications (Ama, Tue 15 Dec 2026), as the design draws them.

import type { StoredNotification } from '@/src/core/shared/notifications/types';
import { amount } from '../model/format';
import { afterWrites, notificationDrafts, notificationWrites } from '../model/notifications';

export function sampleNotifications(now: Date): StoredNotification[] {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const day = (n: number) => new Date(y, m, d + n);
  const names: Record<string, string> = { mtn: 'MTN Mobile Money', everyday: 'Everyday', cash: 'Cash bag' };
  const drafts = notificationDrafts({
    now,
    payments: [
      { key: 'electricity', kind: 'item', name: 'Electricity', date: day(3), amount: 12000, overdue: false, walletId: 'mtn', bucketId: 'bills', itemId: 'electricity', debtId: null },
      { key: 'sewing', kind: 'debt', name: 'Sewing machine', date: day(-3), amount: 5000, overdue: true, walletId: 'mtn', bucketId: null, itemId: null, debtId: 'sewing-machine' },
    ],
    short: { toId: 'mtn', fromId: 'everyday', amount: 26000, by: day(15), bills: 4 },
    lastEntry: day(-4),
    belowCushion: { month: 'May', lowest: 75000, belowZero: false },
    walletName: (id) => names[id ?? ''] ?? 'A wallet',
    money: amount,
  });
  const stored = afterWrites([], notificationWrites([], drafts, [], now));
  // When each arrived, as drawn: 09:00, 08:30, 08:00 today and Monday.
  const at = (key: string) => {
    if (key.startsWith('due:')) return new Date(y, m, d, 9);
    if (key.startsWith('short:')) return new Date(y, m, d, 8, 30);
    if (key.startsWith('overdue:')) return new Date(y, m, d, 8);
    return new Date(y, m, d - 1, 8);
  };
  return stored.map((n) => ({ ...n, createdAt: at(n.dedupeKey), updatedAt: at(n.dedupeKey), readAt: n.dedupeKey.startsWith('forecast:') || n.dedupeKey.startsWith('quiet:') ? at(n.dedupeKey) : null }));
}
