/** Something the ledger will not save, in words for the person. Nothing was saved. */
export class Refused extends Error {
  override name = 'Refused';
}
