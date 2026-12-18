import {
  ILot,
  ILotConsumed,
  IStoredPortfolioItem,
  ITransaction,
  ITransferBreakdown,
} from '../../interfaces/portfolio.interface';
import { LotService } from '../lot/lot.service';
import { SafeMath } from '../safe-math/safe-math.service';

const EPSILON = 0.000001;
const dateOnly = (date: string) => date.slice(0, 10);
const sum = (values: number[]) => values.reduce((a, b) => SafeMath.add(a, b), 0);
const close = (a: number, b: number, tolerance = EPSILON) => Math.abs(a - b) <= tolerance;

function requireCondition(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

type Transfer = {
  out: ITransaction;
  target: IStoredPortfolioItem;
  incoming: ITransaction;
  oldLots: ILot[];
};

/**
 * Repair the latest day's outgoing transfers for one item. Intentionally refuses
 * incomplete or downstream history instead of guessing. The input is never mutated.
 */
export function repairFifoTransfers(
  input: IStoredPortfolioItem[],
  isin: string,
  date: string
): IStoredPortfolioItem[] {
  requireCondition(
    /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)),
    'Invalid repair date'
  );
  const items = JSON.parse(JSON.stringify(input)) as IStoredPortfolioItem[];
  const sources = items.filter(item => item.isin === isin);
  requireCondition(sources.length === 1, 'Expected exactly one source item');
  const source = sources[0];
  const txns = source.transactions || [];
  const outs = txns.filter(t => t.type === 'transfer_out' && dateOnly(t.date) === date);
  requireCondition(outs.length > 0, 'No outgoing transfers found for the selected date');
  requireCondition(
    !txns.some(t => dateOnly(t.date) > date || (dateOnly(t.date) === date && t.type === 'sell')),
    'Source has later transactions or a same-day sale; replay required'
  );
  requireCondition(
    source.lots.every(lot => dateOnly(lot.transferDate || lot.createdDate) <= date),
    'Source has a lot acquired after the repair date'
  );
  requireCondition(
    source.lots.every(lot => lot.currency === 'EUR' && lot.exchangeRate === 1),
    'Only EUR source lots are supported; currency-aware replay required'
  );
  requireCondition(
    new Set(source.lots.map(lot => lot.id)).size === source.lots.length,
    'Duplicate source lot IDs'
  );

  const transfers: Transfer[] = outs.map(out => {
    requireCondition(
      out.qty > 0 && out.counterpartyIsin && out.lotsConsumed?.length,
      `Incomplete outgoing transfer ${out.id}`
    );
    requireCondition(
      close(sum(out.lotsConsumed.map(c => c.qty)), out.qty),
      `Consumed quantity mismatch: ${out.id}`
    );
    requireCondition(
      close(sum(out.lotsConsumed.map(c => c.qty * c.costPerUnit)), out.costBasis, 0.01),
      `Outgoing cost mismatch: ${out.id}`
    );
    requireCondition(
      out.lotsConsumed.every(
        c =>
          c.qty > 0 &&
          source.lots.some(l => l.id === c.lotId && close(l.costPerUnit, c.costPerUnit))
      ),
      `Missing or changed source lot: ${out.id}`
    );
    const targets = items.filter(item => item.isin === out.counterpartyIsin);
    requireCondition(
      targets.length === 1 && targets[0] !== source,
      `Missing or ambiguous target: ${out.id}`
    );
    const target = targets[0];
    const candidates = (target.transactions || []).filter(
      t => t.type === 'transfer_in' && t.counterpartyIsin === isin && dateOnly(t.date) === date
    );
    requireCondition(candidates.length === 1, `Missing or ambiguous incoming transfer: ${out.id}`);
    const incoming = candidates[0];
    requireCondition(
      incoming.qty > 0 &&
        incoming.operationAmount != null &&
        incoming.operationAmount > 0 &&
        (incoming.operationPPU ?? incoming.pricePerUnit) > 0 &&
        close(incoming.costBasis, out.costBasis, 0.01),
      `Incomplete or mismatched incoming transfer: ${incoming.id}`
    );
    requireCondition(
      !(target.transactions || []).some(
        t => (t.type === 'sell' || t.type === 'transfer_out') && dateOnly(t.date) >= date
      ),
      `Target has subsequent disposals; replay required: ${target.isin}`
    );
    const oldLots = target.lots.filter(
      l =>
        l.isTransfer && l.sourceIsin === isin && l.transferDate && dateOnly(l.transferDate) === date
    );
    requireCondition(
      oldLots.length === out.lotsConsumed.length && oldLots.every(l => l.qtyRemaining > 0),
      `Missing or consumed destination lots: ${incoming.id}`
    );
    requireCondition(
      close(sum(oldLots.map(l => l.qtyRemaining)), incoming.qty) &&
        close(sum(oldLots.map(l => l.totalCost)), incoming.costBasis, 0.01),
      `Destination lot totals mismatch: ${incoming.id}`
    );
    requireCondition(
      out.lotsConsumed.every(c => oldLots.filter(l => l.sourceLotId === c.lotId).length === 1),
      `Ambiguous destination lots: ${incoming.id}`
    );
    return { out, target, incoming, oldLots };
  });
  requireCondition(
    new Set(transfers.map(t => t.target.isin)).size === transfers.length,
    'Multiple transfers to the same target require explicit pairing'
  );

  const beforeQty = new Map(
    items.map(item => [item.isin, sum(item.lots.map(lot => lot.qtyRemaining))])
  );
  const beforeCost = sum(items.flatMap(item => item.lots.map(lot => lot.totalCost)));

  // Undo the selected consumptions only; leave all unrelated historical data intact.
  for (const { out } of transfers) {
    for (const consumed of out.lotsConsumed) {
      const lot = source.lots.find(l => l.id === consumed.lotId)!;
      lot.qtyRemaining = SafeMath.add(lot.qtyRemaining, consumed.qty);
      lot.totalCost = SafeMath.add(
        lot.totalCost,
        SafeMath.multiply(consumed.qty, consumed.costPerUnit)
      );
    }
  }

  const matcher = new LotService();
  for (const { out, target, incoming, oldLots } of transfers) {
    const consumed: ILotConsumed[] = [];
    const matched: { lot: ILot; qty: number; cost: number }[] = [];
    matcher.matchLots(source.lots, out.qty, (qty, lot) => {
      const cost = SafeMath.multiply(qty, lot.costPerUnit);
      consumed.push({ lotId: lot.id, qty, costPerUnit: lot.costPerUnit });
      matched.push({ lot, qty, cost });
      lot.qtyRemaining = SafeMath.subtract(lot.qtyRemaining, qty);
      lot.totalCost = SafeMath.subtract(lot.totalCost, cost);
      if (Math.abs(lot.totalCost) < EPSILON) lot.totalCost = 0;
      requireCondition(lot.totalCost >= 0, `Negative remaining cost in ${lot.id}`);
    });
    requireCondition(
      close(sum(consumed.map(c => c.qty)), out.qty),
      `Insufficient source quantity: ${out.id}`
    );

    const oldIds = new Set(oldLots.map(l => l.id));
    target.lots = target.lots.filter(lot => !oldIds.has(lot.id));
    const breakdown: ITransferBreakdown[] = [];
    let targetQty = 0;
    let targetAmount = 0;
    matched.forEach(({ lot, qty, cost }, index) => {
      const last = index === matched.length - 1;
      const ratio = SafeMath.divide(qty, out.qty, 8);
      const qtyReceived = last
        ? SafeMath.subtract(incoming.qty, targetQty)
        : SafeMath.multiply(incoming.qty, ratio);
      const amount = last
        ? SafeMath.subtract(incoming.operationAmount!, targetAmount)
        : SafeMath.multiply(incoming.operationAmount!, ratio);
      requireCondition(
        qtyReceived > 0 && amount > 0,
        `Invalid reconstructed destination tranche: ${incoming.id}`
      );
      const id = `${target.isin}-transfer-${date}-${lot.id}-${index + 1}`;
      requireCondition(
        !target.lots.some(l => l.id === id),
        `Destination lot ID already exists: ${id}`
      );
      const costPerUnit = SafeMath.divide(cost, qtyReceived, 8);
      target.lots.push({
        id,
        createdDate: lot.createdDate,
        qtyRemaining: qtyReceived,
        costPerUnit,
        commission: 0,
        totalCost: cost,
        currency: lot.currency,
        exchangeRate: lot.exchangeRate,
        transferDate: date,
        sourceIsin: isin,
        sourceLotId: lot.id,
        operationPPU: incoming.operationPPU ?? incoming.pricePerUnit,
        operationAmount: amount,
        isTransfer: true,
      });
      breakdown.push({
        sourceLotId: lot.id,
        sourceCreatedDate: lot.createdDate,
        sourceCostPerUnit: lot.costPerUnit,
        consumedQty: qty,
        consumedFiscalCost: cost,
        targetQty: qtyReceived,
        targetCostPerUnit: costPerUnit,
        operationAmount: amount,
      });
      targetQty = SafeMath.add(targetQty, qtyReceived);
      targetAmount = SafeMath.add(targetAmount, amount);
    });
    const cost = sum(matched.map(row => row.cost));
    out.lotsConsumed = consumed;
    out.costBasis = cost;
    out.transferBreakdown = breakdown;
    incoming.costBasis = cost;
    incoming.transferBreakdown = breakdown.map(row => ({ ...row }));
    requireCondition(
      close(targetQty, incoming.qty) && close(targetAmount, incoming.operationAmount!),
      `Transfer totals changed: ${incoming.id}`
    );
  }
  for (const item of items) {
    requireCondition(
      close(sum(item.lots.map(lot => lot.qtyRemaining)), beforeQty.get(item.isin)!),
      `Holding quantity changed: ${item.isin}`
    );
  }
  requireCondition(
    close(sum(items.flatMap(item => item.lots.map(lot => lot.totalCost))), beforeCost, 0.01),
    'Portfolio fiscal cost not conserved'
  );
  return items;
}
