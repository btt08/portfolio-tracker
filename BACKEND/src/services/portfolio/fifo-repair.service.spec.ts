import { describe, expect, it } from 'vitest';
import { ILot, IStoredPortfolioItem, ITransaction } from '../../interfaces/portfolio.interface';
import { repairFifoTransfers } from './fifo-repair.service';

const DATE = '2026-07-21';

function lot(id: string, createdDate: string, qtyRemaining: number, costPerUnit: number): ILot {
  return {
    id,
    createdDate,
    qtyRemaining,
    costPerUnit,
    totalCost: qtyRemaining * costPerUnit,
    commission: 0,
    currency: 'EUR',
    exchangeRate: 1,
  };
}

function item(isin: string, lots: ILot[], transactions: ITransaction[] = []): IStoredPortfolioItem {
  return {
    isin,
    name: isin,
    type: 'Fund',
    link: '',
    currPrice: 20,
    prevPrice: 19,
    priceUnit: 1,
    lots,
    transactions,
    realizedPnl: 0,
  };
}

function transfer(
  type: 'transfer_in' | 'transfer_out',
  other: string,
  qty: number,
  costBasis: number
): ITransaction {
  return {
    id: `${type}-${other}`,
    type,
    date: DATE,
    qty,
    pricePerUnit: 20,
    costBasis,
    proceeds: 0,
    commission: 0,
    realizedPnl: 0,
    counterpartyIsin: other,
    lotsConsumed: [],
    operationAmount: qty * 20,
    operationPPU: 20,
  };
}

function destinationLot(
  id: string,
  sourceLotId: string,
  date: string,
  qty: number,
  cost: number
): ILot {
  return {
    ...lot(id, date, qty, cost / qty),
    totalCost: cost,
    isTransfer: true,
    transferDate: DATE,
    sourceIsin: 'SRC',
    sourceLotId,
    operationPPU: 20,
    operationAmount: qty * 20,
  };
}

function fixture(): IStoredPortfolioItem[] {
  const first = transfer('transfer_out', 'A', 5, 56);
  first.lotsConsumed = [
    { lotId: 'newer', qty: 3, costPerUnit: 12 },
    { lotId: 'older', qty: 2, costPerUnit: 10 },
  ];
  const second = transfer('transfer_out', 'B', 5, 50);
  second.lotsConsumed = [{ lotId: 'older', qty: 5, costPerUnit: 10 }];
  const source = item(
    'SRC',
    [
      lot('newer', '2025-12-01', 0, 12),
      { ...lot('older', '2025-07-01', 2, 10), transferDate: '2025-12-12', isTransfer: true },
    ],
    [first, second]
  );
  const a = item(
    'A',
    [
      destinationLot('a-new', 'newer', '2025-12-01', 3, 36),
      destinationLot('a-old', 'older', '2025-07-01', 2, 20),
    ],
    [transfer('transfer_in', 'SRC', 5, 56)]
  );
  const b = item(
    'B',
    [destinationLot('b-old', 'older', '2025-07-01', 5, 50)],
    [transfer('transfer_in', 'SRC', 5, 50)]
  );
  return [source, a, b];
}

describe('repairFifoTransfers', () => {
  it('reconstructs multiple transfers and destination lots without changing quantities or total fiscal cost', () => {
    const original = fixture();
    const snapshot = JSON.stringify(original);
    const repaired = repairFifoTransfers(original, 'SRC', DATE);
    expect(JSON.stringify(original)).toBe(snapshot);
    const [source, a, b] = repaired;
    expect(source.lots.map(l => [l.id, l.qtyRemaining, l.totalCost])).toEqual([
      ['newer', 2, 24],
      ['older', 0, 0],
    ]);
    expect(source.transactions[0].lotsConsumed).toEqual([
      { lotId: 'older', qty: 5, costPerUnit: 10 },
    ]);
    expect(source.transactions[1].lotsConsumed).toEqual([
      { lotId: 'older', qty: 4, costPerUnit: 10 },
      { lotId: 'newer', qty: 1, costPerUnit: 12 },
    ]);
    expect(source.transactions.map(t => t.costBasis)).toEqual([50, 52]);
    expect(a.transactions[0].costBasis).toBe(50);
    expect(b.transactions[0].costBasis).toBe(52);
    expect(a.lots.map(l => l.qtyRemaining)).toEqual([5]);
    expect(b.lots.map(l => l.qtyRemaining)).toEqual([4, 1]);
    expect(a.lots[0].createdDate).toBe('2025-07-01');
    expect(b.lots.map(l => l.operationAmount)).toEqual([80, 20]);
    expect(source.transactions[0].transferBreakdown).toEqual(a.transactions[0].transferBreakdown);
    expect(source.transactions[1].transferBreakdown).toEqual(b.transactions[0].transferBreakdown);
    expect(repaired.flatMap(i => i.lots).reduce((s, l) => s + l.totalCost, 0)).toBe(126);
    expect(repairFifoTransfers(repaired, 'SRC', DATE)).toEqual(repaired);
  });

  it('rejects subsequent source and destination disposals, without mutating input', () => {
    for (const index of [0, 1]) {
      const data = fixture();
      data[index].transactions.push({ ...transfer('transfer_out', 'X', 1, 1), date: '2026-08-01' });
      const snapshot = JSON.stringify(data);
      expect(() => repairFifoTransfers(data, 'SRC', DATE)).toThrow(
        /later transactions|subsequent disposals/
      );
      expect(JSON.stringify(data)).toBe(snapshot);
    }
  });

  it('rejects incomplete or ambiguous history and inconsistent destination holdings', () => {
    const ambiguous = fixture();
    ambiguous[1].transactions.push({ ...ambiguous[1].transactions[0], id: 'duplicate' });
    expect(() => repairFifoTransfers(ambiguous, 'SRC', DATE)).toThrow(/ambiguous incoming/);
    const incomplete = fixture();
    incomplete[1].lots[0].qtyRemaining -= 1;
    expect(() => repairFifoTransfers(incomplete, 'SRC', DATE)).toThrow(
      /Destination lot totals mismatch/
    );
    const nonEur = fixture();
    nonEur[0].lots[0].currency = 'USD';
    expect(() => repairFifoTransfers(nonEur, 'SRC', DATE)).toThrow(/Only EUR/);
  });
});
