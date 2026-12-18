# Backend Technical Notes

## Transfer FIFO Fiscal (Spain)

The transfer workflow now separates fiscal values from operational values.

### Fiscal semantics (authoritative)

- `lot.costPerUnit`: fiscal unit cost.
- `lot.totalCost`: remaining fiscal cost of the lot.
- `transaction.costBasis`: fiscal cost basis of the transaction.

### Operational semantics (informational)

- `lot.operationPPU` and `lot.operationAmount`: transfer order values.
- `transaction.operationPPU` and `transaction.operationAmount`: transfer order values.
- `transaction.transferBreakdown`: fiscal tranche details used to build destination lots.

Operational values must never drive fiscal PnL calculations.

## Transfer API compatibility

Canonical fields for transfer payload:

- `sourceOpAmount`
- `targetOpAmount`

Validation currently allows a maximum difference of `0.01 EUR` between source and target operation amounts.

## Historical Migration

A migration script recalculates legacy `transfer_in` lots using fiscal FIFO from matching `transfer_out` transactions.

Run from `BACKEND`:

```bash
npm run migrate
```

Behavior:

- Creates a backup file next to portfolio data using `.bak` suffix with timestamp.
- Rebuilds destination transfer lots by fiscal tranches.
- Preserves operational values for audit.
- Enforces invariants:
  - Sum of destination tranche qty equals `transfer_in.qty`.
  - Sum of destination fiscal cost equals total fiscal cost consumed in source.

## Repairing FIFO transfer selection

Sales and transfers select lots by their original fiscal acquisition date. Transferred
lots retain that date; their arrival date must not replace it for FIFO ordering. Ties
retain the stored lot order. Invalid active-lot acquisition dates fail before any lot is
consumed.

A sale or outgoing transfer can only consume lots that had already arrived in the fund
on the transaction date. A backdated sale or transfer is rejected if the source has a
later recorded disposal; backdated incoming transfers are also rejected if the target has
a later disposal. Such changes require replaying history rather than using today's lot
balances. Same-day operations retain their recorded order.

The existing `migrate` script is not a FIFO replay and must not be used to repair
transactions that were already consumed or transferred onward. For the limited case of
the latest day's outgoing transfers from an EUR fund, `repair-fifo` produces a **new**
reconstructed JSON file without modifying the input:

```bash
npm run repair-fifo -- <input.json> <new-output.json> <source-isin> <YYYY-MM-DD>
```

It restores the selected consumptions, reapplies them in fiscal FIFO order, rebuilds
unconsumed destination tranches, and verifies share quantities and aggregate fiscal cost.
It requires unambiguous linked transfers and refuses later source transactions, same-day
source sales, later or same-day destination disposals, non-EUR source lots, missing
history, and inconsistent balances. Those cases require a more complete audited replay.
The output file must not already exist. Review it and compare with broker statements
before use; this tool does not automatically replace live data. Stop the backend before
replacing its portfolio file, otherwise the running server can overwrite changes from
memory. Keep an independent backup and confirm the printed input hash still matches the
live file before replacement.

## Tests

Transfer coverage was added in:

- `src/services/portfolio/portfolio.service.spec.ts`
- `src/validation/schemas.spec.ts`
