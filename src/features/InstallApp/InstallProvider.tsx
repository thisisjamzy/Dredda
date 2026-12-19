'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { detectInstallKind, rememberInstalled, wasInstalled, type InstallKind } from './installState';

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

type InstallContextValue = {
  kind: InstallKind;
  /** Shows the browser's own install prompt. Resolves true if accepted. */
  install: () => Promise<boolean>;
  /** Which Install button has its pop-up open, if any. */
  openId: string | null;
  setOpenId: (id: string | null) => void;
};

const InstallContext = createContext<InstallContextValue | null>(null);

/** Shares one install state with every Install button on a page, so only
 *  one pop-up is open at a time and all buttons say Open Dredda once the
 *  app is installed. */
export function InstallProvider({ children }: { children: ReactNode }) {
  const [kind, setKind] = useState<InstallKind>('manual');
  const [deferred, setDeferred] = useState<PromptEvent | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    // Reading the browser can only happen after the first paint.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setKind(detectInstallKind(navigator, standalone, wasInstalled()));

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as PromptEvent);
      setKind((k) => (k === 'installed' ? k : 'prompt'));
    };
    const onInstalled = () => {
      rememberInstalled();
      setDeferred(null);
      setKind('installed');
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    if (outcome === 'accepted') {
      rememberInstalled();
      setKind('installed');
      return true;
    }
    return false;
  }, [deferred]);

  const value = useMemo(() => ({ kind, install, openId, setOpenId }), [kind, install, openId]);
  return <InstallContext.Provider value={value}>{children}</InstallContext.Provider>;
}

export function useInstall(): InstallContextValue {
  const ctx = useContext(InstallContext);
  if (!ctx) throw new Error('useInstall must be used inside InstallProvider');
  return ctx;
}
