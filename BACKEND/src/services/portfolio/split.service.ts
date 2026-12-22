import { IStoredPortfolioItem, ITransaction } from '../../interfaces/portfolio.interface';

/** Convert all history to the selected security's new share units, without changing monetary totals. */
export function splitPortfolio(
  input: IStoredPortfolioItem[],
  isin: string,
  oldShares: number,
  newShares: number,
  adjustPrices: boolean
): IStoredPortfolioItem[] {
  if (
    !Number.isSafeInteger(oldShares) ||
    !Number.isSafeInteger(newShares) ||
    oldShares <= 0 ||
    newShares <= 0 ||
    oldShares === newShares
  ) {
    throw new Error('Enter two different positive whole numbers for the split ratio');
  }
  const items = JSON.parse(JSON.stringify(input)) as IStoredPortfolioItem[];
  const matches = items.filter(item => item.isin === isin);
  if (matches.length !== 1) throw new Error('Holding not found or ISIN is ambiguous');
  const item = matches[0];
  if (!item.lots.some(lot => lot.qtyRemaining > 0)) throw new Error('Holding has no shares');

  const factor = newShares / oldShares;
  const scale = (value: number, multiplier: number): number => {
    const result = Number((value * multiplier).toPrecision(15));
    // Existing portfolio math assumes decimal strings, not scientific notation.
    if (!Number.isFinite(result) || (value !== 0 && result === 0) || /e/i.test(result.toString())) {
      throw new Error('Split ratio produces a value outside the supported numeric range');
    }
    return result;
  };

  // Both sides must be uniquely matched before either is changed. Some imported
  // records lack details; rewriting those would silently break their audit trail.
  const related = items.flatMap(owner =>
    (owner.transactions || [])
      .filter(
        txn =>
          (txn.type === 'transfer_in' || txn.type === 'transfer_out') &&
          (owner.isin === isin || txn.counterpartyIsin === isin)
      )
      .map(txn => ({ owner, txn }))
  );
  const counterpart = (owner: IStoredPortfolioItem, txn: ITransaction) =>
    related.filter(
      other =>
        other.owner.isin === txn.counterpartyIsin &&
        other.txn.counterpartyIsin === owner.isin &&
        other.txn.type !== txn.type &&
        other.txn.date === txn.date &&
        JSON.stringify(other.txn.transferBreakdown) === JSON.stringify(txn.transferBreakdown)
    );
  for (const { owner, txn } of related) {
    if (
      !txn.counterpartyIsin ||
      !txn.transferBreakdown?.length ||
      counterpart(owner, txn).length !== 1
    ) {
      throw new Error(`Missing or ambiguous linked transfer for transaction ${txn.id}`);
    }
  }

  for (const lot of item.lots) {
    lot.qtyRemaining = scale(lot.qtyRemaining, factor);
    lot.costPerUnit = scale(lot.costPerUnit, 1 / factor);
    if (lot.operationPPU != null) lot.operationPPU = scale(lot.operationPPU, 1 / factor);
  }
  if (adjustPrices) {
    item.currPrice = scale(item.currPrice, 1 / factor);
    item.prevPrice = scale(item.prevPrice, 1 / factor);
  }
  for (const owner of items) {
    for (const txn of owner.transactions || []) {
      if (owner.isin === isin) {
        txn.qty = scale(txn.qty, factor);
        txn.pricePerUnit = scale(txn.pricePerUnit, 1 / factor);
        if (txn.operationPPU != null) txn.operationPPU = scale(txn.operationPPU, 1 / factor);
        for (const consumed of txn.lotsConsumed || []) {
          consumed.qty = scale(consumed.qty, factor);
          consumed.costPerUnit = scale(consumed.costPerUnit, 1 / factor);
        }
      }
      if (!txn.transferBreakdown || (txn.type !== 'transfer_in' && txn.type !== 'transfer_out'))
        continue;
      const sourceIsin = txn.type === 'transfer_out' ? owner.isin : txn.counterpartyIsin;
      const targetIsin = txn.type === 'transfer_in' ? owner.isin : txn.counterpartyIsin;
      for (const row of txn.transferBreakdown) {
        if (sourceIsin === isin) {
          row.consumedQty = scale(row.consumedQty, factor);
          row.sourceCostPerUnit = scale(row.sourceCostPerUnit, 1 / factor);
        }
        if (targetIsin === isin) {
          row.targetQty = scale(row.targetQty, factor);
          row.targetCostPerUnit = scale(row.targetCostPerUnit, 1 / factor);
        }
      }
    }
  }
  return items;
}
