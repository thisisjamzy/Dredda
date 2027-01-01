// What a script needs of the app's saves, in one place.
import { openLedger } from '@/src/core/ledger/client/current';
export { Draft, sideLine, when } from '@/src/entities/Money/api/ledgerDraft';
export const book = () => openLedger().book;
