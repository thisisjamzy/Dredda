'use client';

import { useCallback, useState } from 'react';
import { useWalletWriter } from '@/src/entities/Money';
import { Toast } from '@/src/shared/ui';
import type { Done } from './parts';

/** The message after something is saved, with Undo when it can be taken back. */
export function useDone(): { done: Done; toast: React.ReactNode } {
  const { run, preview } = useWalletWriter();
  const [last, setLast] = useState<{ message: string; undo?: (uid: string) => Promise<void> } | null>(null);
  const done = useCallback<Done>((message, undo) => setLast({ message: preview ? `${message}. The preview keeps nothing.` : message, undo: preview ? undefined : undo }), [preview]);
  const undo = last?.undo;
  const toast = (
    <Toast
      message={last?.message ?? null}
      onClose={() => setLast(null)}
      action={
        undo
          ? {
              label: 'Undo',
              run: async () => {
                const { ok } = await run((uid) => undo(uid));
                setLast({ message: ok ? 'Undone' : 'It could not be undone. Try again.' });
              },
            }
          : undefined
      }
    />
  );
  return { done, toast };
}
