// The new wallet form's state and checks (Wallets page, section 3). Pure;
// tested in test/moneyWallets.test.ts.

import { abbreviate, amountOf, nameProblems, toneOf, type NameProblems, type WalletTone } from '@/src/entities/Money';

export interface Draft {
  name: string;
  shortName: string;
  /** The person changed the abbreviation, so a new name no longer replaces it. */
  shortEdited: boolean;
  type: string;
  amount: string;
  use: string | null;
  blocked: boolean;
  tone: WalletTone;
  /** A colour of their own, over the tone. */
  colour: string | null;
  /** The person picked a colour, so a new type no longer replaces it. */
  toneEdited: boolean;
}

export const emptyDraft = (): Draft => ({
  name: '',
  shortName: '',
  shortEdited: false,
  type: 'Current Account',
  amount: '',
  use: 'Everyday spending',
  blocked: false,
  tone: toneOf('Current Account'),
  colour: null,
  toneEdited: false,
});

export function withName(d: Draft, name: string): Draft {
  return { ...d, name, shortName: d.shortEdited ? d.shortName : abbreviate(name) };
}

export function withType(d: Draft, type: string): Draft {
  return { ...d, type, tone: d.toneEdited ? d.tone : toneOf(type) };
}

export function detailProblems(d: Draft, wallets: { id: string; name: string; shortName: string }[]): NameProblems {
  return nameProblems(d.name, d.shortName, wallets);
}

export const canContinue = (p: NameProblems) => !p.name && !p.shortName;

export { amountOf };
