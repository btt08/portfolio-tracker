import { IStoredPortfolioItem } from '../../interfaces/portfolio.interface';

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
  if (item.type.toLowerCase() !== 'stock') throw new Error('Splits are only supported for stocks');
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

  for (const lot of item.lots) {
    lot.qtyRemaining = scale(lot.qtyRemaining, factor);
    lot.costPerUnit = scale(lot.costPerUnit, 1 / factor);
  }
  if (adjustPrices) {
    item.currPrice = scale(item.currPrice, 1 / factor);
    item.prevPrice = scale(item.prevPrice, 1 / factor);
  }
  for (const txn of item.transactions || []) {
    txn.qty = scale(txn.qty, factor);
    txn.pricePerUnit = scale(txn.pricePerUnit, 1 / factor);
    for (const consumed of txn.lotsConsumed || []) {
      consumed.qty = scale(consumed.qty, factor);
      consumed.costPerUnit = scale(consumed.costPerUnit, 1 / factor);
    }
  }
  return items;
}
