import { ILot, IStoredPortfolioItem } from '../../interfaces/portfolio.interface';
import { SafeMath } from '../safe-math/safe-math.service';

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
