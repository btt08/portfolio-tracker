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

## Since-entry performance

The portfolio response also includes `entryMetrics` for each item and active lot. These
are display-only calculations and do not replace fiscal costs, sales, realized PnL, or the
portfolio summary. For purchases, remaining entry cost includes the original purchase cost
and fees when a linked buy transaction is available. For transfers, the destination
tranche's original operation amount divided by its original quantity gives the entry cost
per share; this is multiplied by the currently held quantity. Multiple active lots are
combined by summing their costs and market values before calculating the percentage.

New transfer breakdowns link each tranche to its destination lot with `targetLotId`.
Older transfers are matched using their date, source, source lot and operation amount;
no data migration is required. If the match is missing or ambiguous, the affected entry
metrics are `null` rather than estimated from fiscal cost. Non-EUR transfer entry metrics
are also unavailable because the existing inherited exchange rate is the fiscal rate, not
necessarily the exchange rate at transfer entry. Lot PnL is in the lot currency; item
totals use EUR. JSON exports remain raw portfolio data and CSV columns remain fiscal.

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

## Tests

Transfer coverage was added in:

- `src/services/portfolio/portfolio.service.spec.ts`
- `src/validation/schemas.spec.ts`
