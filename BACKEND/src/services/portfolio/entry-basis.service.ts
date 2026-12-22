import { ILot, IStoredPortfolioItem } from '../../interfaces/portfolio.interface';
import { SafeMath } from '../safe-math/safe-math.service';

const QUANTITY_TOLERANCE = 0.000001;

/**
 * Replay a fund's EUR transaction history as a moving-average entry-cost pool.
 * This is display-only: fiscal lots and their FIFO consumptions are not changed.
 * Return null when the history or currency information cannot support a replay.
 */
export function pooledEntryCost(item: IStoredPortfolioItem): number | null {
  if (
    item.lots.some(
      lot =>
        lot.currency !== 'EUR' ||
        (lot.exchangeRate != null && lot.exchangeRate !== 1) ||
        !Number.isFinite(lot.qtyRemaining) ||
        lot.qtyRemaining < 0
    )
  )
    return null;

  const transactions = item.transactions || [];
  const ids = new Set<string>();
  for (const transaction of transactions) {
    if (
      !transaction.id ||
      ids.has(transaction.id) ||
      typeof transaction.date !== 'string' ||
      !Number.isFinite(Date.parse(transaction.date)) ||
      !Number.isFinite(transaction.qty) ||
      transaction.qty <= 0
    )
      return null;
    ids.add(transaction.id);
  }

  // Same-day transactions keep their recorded order, matching the FIFO service.
  const ordered = transactions
    .map((transaction, index) => ({
      transaction,
      index,
      day: new Date(transaction.date).toISOString().slice(0, 10),
    }))
    .sort((a, b) => a.day.localeCompare(b.day) || a.index - b.index);

  let quantity = 0;
  let cost = 0;
  for (const { transaction } of ordered) {
    switch (transaction.type) {
      case 'buy':
      case 'transfer_in': {
        const amount =
          transaction.type === 'buy' ? transaction.costBasis : transaction.operationAmount;
        if (amount == null || !Number.isFinite(amount) || amount < 0) return null;
        if (transaction.type === 'transfer_in' && amount === 0) return null;
        quantity += transaction.qty;
        cost += amount;
        break;
      }
      case 'sell':
      case 'transfer_out': {
        if (transaction.qty - quantity > QUANTITY_TOLERANCE || quantity <= 0) return null;
        if (transaction.qty >= quantity - QUANTITY_TOLERANCE) {
          quantity = 0;
          cost = 0;
        } else {
          cost *= (quantity - transaction.qty) / quantity;
          quantity -= transaction.qty;
        }
        break;
      }
      default:
        return null;
    }
    if (!Number.isFinite(quantity) || !Number.isFinite(cost)) return null;
  }

  const actualQuantity = item.lots.reduce((sum, lot) => sum + lot.qtyRemaining, 0);
  if (Math.abs(quantity - actualQuantity) > QUANTITY_TOLERANCE) return null;
  return cost;
}

/** Remaining entry cost in the lot's currency, or null when it cannot be established. */
export function entryCostForLot(lot: ILot, item: IStoredPortfolioItem): number | null {
  if (
    !lot.isTransfer &&
    !lot.transferDate &&
    !lot.sourceIsin &&
    !lot.sourceLotId &&
    lot.operationAmount == null &&
    lot.operationPPU == null &&
    !lot.id.includes('-transfer-')
  ) {
    const buys = (item.transactions || []).filter(t => t.type === 'buy' && t.lotId === lot.id);
    if (buys.length === 1 && buys[0].qty >= lot.qtyRemaining && buys[0].qty > 0) {
      return SafeMath.multiply(lot.qtyRemaining, SafeMath.divide(buys[0].costBasis, buys[0].qty));
    }
    return lot.totalCost;
  }

  // The inherited fiscal exchange rate is not necessarily the rate at transfer entry.
  if (
    lot.currency !== 'EUR' ||
    !lot.transferDate ||
    !lot.sourceIsin ||
    !lot.sourceLotId ||
    lot.operationAmount == null ||
    lot.operationAmount <= 0
  )
    return null;

  const candidates = (item.transactions || [])
    .filter(
      t =>
        t.type === 'transfer_in' &&
        t.date.slice(0, 10) === lot.transferDate!.slice(0, 10) &&
        t.counterpartyIsin === lot.sourceIsin
    )
    .flatMap(t => t.transferBreakdown || [])
    .filter(
      row =>
        row.sourceLotId === lot.sourceLotId &&
        row.targetQty > 0 &&
        row.operationAmount != null &&
        Math.abs(row.operationAmount - lot.operationAmount!) < 0.000001
    );

  const linked = candidates.filter(row => row.targetLotId === lot.id);
  const matches = linked.length ? linked : candidates.filter(row => !row.targetLotId);
  if (matches.length !== 1) return null;
  return SafeMath.multiply(
    lot.qtyRemaining,
    SafeMath.divide(matches[0].operationAmount!, matches[0].targetQty)
  );
}
