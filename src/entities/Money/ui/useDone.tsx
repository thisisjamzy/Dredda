'use client';

import { useCallback, useState } from 'react';
import { Toast } from '@/src/shared/ui';
import { useWalletWriter } from '../api/useWalletWriter';
import type { DebtMessage } from '../model/lastDelete';
import type { Done } from './FormParts';

/** The message after something is saved, with Undo when it can be taken back.
 *  `first` gives one handed over from the page before this one. */
export function useDone(first?: () => DebtMessage | null): { done: Done; toast: React.ReactNode } {
  const { run, preview } = useWalletWriter();
  const [last, setLast] = useState<DebtMessage | null>(() => first?.() ?? null);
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
