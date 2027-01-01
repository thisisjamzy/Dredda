'use client';

// "Deleted", with Undo. Kept outside the page that deleted, because the
// page is often closed by it (an entry's own page, or its edit form).

import { useSyncExternalStore } from 'react';
import { Toast } from '@/src/shared/ui';

interface Deleted {
  message: string;
  undo: (() => Promise<void>) | null;
}

let now: Deleted | null = null;
const listeners = new Set<() => void>();
const set = (d: Deleted | null) => {
  now = d;
  listeners.forEach((l) => l());
};
export const showDeleted = (message: string, undo: () => Promise<void>) => set({ message, undo });

export function DeletedToast() {
  const d = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => now,
    () => null,
  );
  return (
    <Toast
      message={d?.message ?? null}
      onClose={() => set(null)}
      action={
        d?.undo
          ? {
              label: 'Undo',
              run: async () => {
                try {
                  await d.undo!();
                  set({ message: 'Undone. It is back as it was.', undo: null });
                } catch (e) {
                  set({ message: e instanceof Error ? e.message : 'That could not be undone.', undo: null });
                }
              },
            }
          : undefined
      }
    />
  );
}
