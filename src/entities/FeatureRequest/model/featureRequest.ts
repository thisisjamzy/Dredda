// Request a feature (build brief D3). People write and read their own; only
// the team (Admin SDK) changes `status`. Pure.

export type RequestStatus = 'received' | 'planned' | 'built';

/** users/{uid}/featureRequests/{id} */
export interface FeatureRequest {
  id: string;
  title: string;
  wish: string;
  today: string;
  area: string | null;
  mayContact: boolean;
  status: RequestStatus;
  createdAt: Date;
}

export const AREAS = ['Transactions', 'Debts', 'Baskets', 'Wallets', 'Somewhere new'];
export const STATUS_LABEL: Record<RequestStatus, string> = { received: 'Received', planned: 'Planned', built: 'Built' };
export const TITLE_MAX = 80;
export const TEXT_MAX = 1000;

export interface RequestDraft {
  title: string;
  wish: string;
  today: string;
  area: string | null;
  mayContact: boolean;
}

export const emptyRequest = (): RequestDraft => ({ title: '', wish: '', today: '', area: null, mayContact: true });

/** What still needs saying before it can be sent. */
export function requestProblems(d: RequestDraft): { title: string | null; wish: string | null } {
  return { title: d.title.trim() ? null : 'Give it a short name.', wish: d.wish.trim() ? null : 'Say how you wish it would work.' };
}

/** The document as it is written: trimmed, within its lengths, status received. */
export function requestInput(d: RequestDraft) {
  return {
    title: d.title.trim().slice(0, TITLE_MAX),
    wish: d.wish.trim().slice(0, TEXT_MAX),
    today: d.today.trim().slice(0, TEXT_MAX),
    area: d.area && AREAS.includes(d.area) ? d.area : null,
    mayContact: d.mayContact,
    status: 'received' as const,
  };
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Sent today", "Sent 2 Dec" */
export function sentLabel(at: Date, now: Date): string {
  if (at.toDateString() === now.toDateString()) return 'Sent today';
  return `Sent ${at.getDate()} ${SHORT_MONTHS[at.getMonth()]}${at.getFullYear() === now.getFullYear() ? '' : ` ${at.getFullYear()}`}`;
}

/** Newest first. */
export const newestFirst = (all: FeatureRequest[]) => [...all].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
