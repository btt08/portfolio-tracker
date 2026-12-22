# Backend Technical Notes

## Local-only security

- The backend listens on `127.0.0.1` only. The development UI at
  `http://localhost:4200` or `http://127.0.0.1:4200` can call the local API.
- Requests with an untrusted `Host` or `Origin` are rejected. API requests require
  `X-Portfolio-Client: 1` (the frontend adds it automatically); CORS preflights
  from the allowed origins are permitted. JSON requests are limited to 1 MiB.
- Price refresh is now `POST /api/portfolio/refresh`, not `GET`. External scripts
  that call the API must include `X-Portfolio-Client: 1`.
- Price scraping accepts only HTTPS Investing.com URLs. Main-page redirects must
  remain on `investing.com`, `www.investing.com` or `es.investing.com`; other
  network requests are limited to HTTPS Investing.com domains. Unsupported saved
  links are skipped. This policy may need review if the price provider changes.
- Puppeteer requires Node >=22.12; the frontend requires a newer compatible Node
  version. Both projects declare the combined supported versions in `engines`.
  A normal installation downloads a compatible Chrome. If installation skipped that
  download, run `npx puppeteer browsers install chrome`.

The client header is **not a secret or authentication**: other local processes can
send it. The origin and host checks protect the intended local browser workflow, not
an internet-facing deployment. Do not expose this backend directly to the network.
Before a future Docker/web deployment, implement real authentication and authorization,
TLS, an appropriate CSRF strategy, trusted reverse-proxy and host configuration,
network egress restrictions, and persistent storage/backups for portfolio data. The
loopback-only listener intentionally prevents access from another container until a
reviewed deployment configuration is implemented.

The `ws` override pins a patched version because the registry advertised a newer
version whose archive was unavailable during this update. Reassess the override on
future dependency upgrades; don't remove it without rerunning `npm audit`.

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

## Stock splits

`POST /api/portfolio/:isin/split` accepts positive whole-number `oldShares` and
`newShares`. The split applies to the current holding; it does not replay trades from a
past effective date. Lots and historical transactions
are expressed in the new units, while cost basis, proceeds, commissions and realized
gains stay unchanged. Only stocks are supported; fund transfer records are left unchanged.
Very small or large results outside the existing numeric support are rejected. Fractional
shares are retained; cash in lieu is not modeled. Current and previous prices are assumed
to already reflect the split and are not
adjusted by the split operation.

After saving a split, the frontend requests a price refresh with `requiredIsin` in the
`POST /api/portfolio/refresh` body. The refresh reports an error if that stock's quote
cannot be fetched; failures for other holdings do not prevent the stock from updating.
The saved split remains in place if refreshing prices fails.

Before saving, the backend copies the original `portfolio.json` to a unique timestamped
`.bak` file in the same directory, then atomically replaces the portfolio. A failed
backup or save leaves the in-memory portfolio unchanged. A stale on-disk file is
rejected instead of overwritten. To undo a split, stop the backend and restore the
appropriate backup as `portfolio.json` (after preserving any subsequent changes).

## Since-entry performance

The portfolio response also includes `entryMetrics` for each item and active lot. These
are display-only calculations and do not replace fiscal costs, sales, realized PnL, or the
portfolio summary. For EUR funds with complete transaction history, the entry view replays
transactions chronologically into a moving-average pool: purchases add their full cost,
incoming transfers add their operation amount, and sales or outgoing transfers remove cost
in proportion to units disposed. Same-day transactions use their recorded order. The
remaining pooled cost is allocated to active lots by quantity for display; these lot-level
entry figures are not the original cost of each lot.

When a fund has disposals but its history cannot be replayed, entry metrics are `null`
rather than guessed. The moving-average replay currently supports EUR lots with an
exchange rate of 1; non-EUR funds with disposals remain unavailable because historical
entry exchange rates may be missing. For legacy histories without disposals, the existing
per-lot calculation remains available when its purchase or transfer details are reliable.
Lot PnL is in the lot currency; item totals use EUR. JSON exports remain raw portfolio
data and CSV columns remain fiscal.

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
