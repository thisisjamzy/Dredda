// How this browser can install Dredda (handover, Landing section 2).
//   prompt     Chrome, Edge or Android offered their install prompt
//   ios        Safari on iPhone or iPad: Share, then Add to Home Screen
//   macSafari  Safari on a Mac: File, then Add to Dock
//   manual     no prompt yet (or a browser without one): show the steps
//   installed  Dredda already runs as an app on this device
export type InstallKind = 'prompt' | 'ios' | 'macSafari' | 'manual' | 'installed';

const INSTALLED_KEY = 'dredda.installed';

export function detectInstallKind(nav: Navigator, standalone: boolean, remembered: boolean): InstallKind {
  if (standalone || remembered) return 'installed';
  const ua = nav.userAgent;
  const touchMac = /Macintosh/.test(ua) && nav.maxTouchPoints > 1;
  const isIos = /iPhone|iPad|iPod/.test(ua) || touchMac;
  const isSafari = /Safari/.test(ua) && !/Chrome|CriOS|FxiOS|EdgiOS|Edg\//.test(ua);
  if (isIos) return 'ios';
  if (isSafari && /Macintosh/.test(ua)) return 'macSafari';
  return 'manual';
}

export function rememberInstalled(): void {
  try {
    localStorage.setItem(INSTALLED_KEY, '1');
  } catch {
    // Private mode: the display-mode check still covers the installed app.
  }
}

export function wasInstalled(): boolean {
  try {
    return localStorage.getItem(INSTALLED_KEY) === '1';
  } catch {
    return false;
  }
}
