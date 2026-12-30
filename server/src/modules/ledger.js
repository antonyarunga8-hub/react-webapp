import { randomUUID } from 'node:crypto';
/** Posts one balanced double-entry transaction. Lines: { account, debit?, credit?, vendorId? }. The database rejects an unbalanced one at commit. */
export async function post(d, { currency, refType, refId, memo }, lines) {
  const txn = randomUUID();
  for (const l of lines) {
    let { debit = 0, credit = 0 } = l;
    if (debit < 0) { credit = -debit; debit = 0; } if (credit < 0) { debit = -credit; credit = 0; }
    if (debit || credit) await d.insert('ledger_entries', { txn_id: txn, account: l.account, vendor_id: l.vendorId ?? null, currency, debit_minor: debit, credit_minor: credit, ref_type: refType, ref_id: String(refId), memo });
  }
  return txn;
}
