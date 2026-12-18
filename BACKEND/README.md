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
