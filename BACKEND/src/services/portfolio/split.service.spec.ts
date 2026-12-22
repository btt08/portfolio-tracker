import { describe, expect, it, vi } from 'vitest';
import { ILot, IStoredPortfolioItem } from '../../interfaces/portfolio.interface';
import { PortfolioRepository } from './portfolio-repository.service';
import { PortfolioService } from './portfolio.service';
import { splitPortfolio } from './split.service';

const lot = (id: string, qty: number, price: number): ILot => ({
  id,
  createdDate: '2025-01-01',
  qtyRemaining: qty,
  costPerUnit: price,
  commission: 0,
  totalCost: qty * price,
  currency: 'EUR',
  exchangeRate: 1,
});
const item = (isin: string, lots: ILot[]): IStoredPortfolioItem => ({
  isin,
  name: isin,
  type: 'Fund',
  link: '',
  currPrice: 12,
  prevPrice: 10,
  lots,
  priceUnit: 1,
  realizedPnl: 0,
  transactions: [],
});
function serviceFor(items: IStoredPortfolioItem[], saveWithBackup = vi.fn()): PortfolioService {
  const repo = {
    portfolioExists: () => true,
    loadPortfolio: () => structuredClone(items),
    save: vi.fn(),
    saveWithBackup,
    watch: vi.fn(),
  } as unknown as PortfolioRepository;
  return new PortfolioService(repo, undefined, undefined, { autoPersist: false });
}

describe('splitPortfolio', () => {
  it('converts lots and past trades while preserving monetary amounts and subsequent FIFO sales', () => {
    const service = serviceFor([item('ABC', [lot('a', 100, 5), lot('b', 25, 8)])]);
    expect(service.sellFromItem('ABC', '2025-02-01', 10, 12, 1).success).toBe(true);
    const before = structuredClone(service.getRawPortfolio());
    service.applySplit('ABC', 10, 1, true);
    const updated = service.getRawPortfolio()[0];
    expect(updated.lots.map(l => [l.qtyRemaining, l.costPerUnit, l.totalCost])).toEqual([
      [9, 50, 450],
      [2.5, 80, 200],
    ]);
    expect(updated.transactions[0]).toMatchObject({
      qty: 1,
      pricePerUnit: 120,
      costBasis: 50,
      proceeds: 120,
      commission: 1,
      realizedPnl: 69,
    });
    expect(updated.transactions[0].lotsConsumed[0]).toMatchObject({ qty: 1, costPerUnit: 50 });
    expect(updated.realizedPnl).toBe(69);
    expect([updated.currPrice, updated.prevPrice]).toEqual([120, 100]);
    expect(service.sellFromItem('ABC', '2025-03-01', 1, 120, 0).success).toBe(true);
    expect(service.getRawPortfolio()[0].transactions[1].costBasis).toBe(50);
    expect(before[0].lots[0].qtyRemaining).toBe(90);
  });

  it('supports forward and repeated splits without adjusting already-current quotes', () => {
    const input = [item('ABC', [lot('a', 15, 6)])];
    const reverse = splitPortfolio(input, 'ABC', 10, 1, false);
    expect(reverse[0].lots[0]).toMatchObject({ qtyRemaining: 1.5, costPerUnit: 60, totalCost: 90 });
    expect(reverse[0].currPrice).toBe(12);
    const forward = splitPortfolio(reverse, 'ABC', 1, 10, false);
    expect(forward[0].lots[0]).toMatchObject({ qtyRemaining: 15, costPerUnit: 6, totalCost: 90 });
    expect(input[0].lots[0].qtyRemaining).toBe(15);
  });

  it('preserves entry basis for partially sold purchase lots after a non-integer split', () => {
    const service = serviceFor([item('ABC', [])]);
    const purchase = lot('a', 9, 10);
    purchase.commission = 9;
    purchase.totalCost = 99;
    service.addLotToItem('ABC', purchase);
    service.sellFromItem('ABC', '2025-02-01', 3, 12, 0);
    const before = service.getPortfolio()!.items[0].entryMetrics!.totalInvested;
    service.applySplit('ABC', 4, 1, false);
    expect(service.getPortfolio()!.items[0].numShares).toBe(1.5);
    expect(service.getPortfolio()!.items[0].entryMetrics!.totalInvested).toBe(before);
    expect(service.getRawPortfolio()[0].transactions[0]).toMatchObject({
      qty: 2.25,
      costBasis: 99,
    });
  });

  it.each(['SRC', 'TGT'])(
    'updates only the %s side of both linked transfer breakdowns',
    splitIsin => {
      const service = serviceFor([item('SRC', [lot('a', 100, 5)]), item('TGT', [])]);
      expect(
        service.transferBetweenFunds('SRC', {
          date: '2025-02-01',
          sourceQtySold: 20,
          sourcePPU: 10,
          sourceOpAmount: 200,
          targetIsin: 'TGT',
          targetQtyReceived: 40,
          targetPPU: 5,
          targetOpAmount: 200,
        }).success
      ).toBe(true);
      const before = structuredClone(service.getRawPortfolio());
      service.applySplit(splitIsin, 10, 1, false);
      const [source, target] = service.getRawPortfolio();
      const out = source.transactions[0];
      const incoming = target.transactions[0];
      expect(out.transferBreakdown).toEqual(incoming.transferBreakdown);
      const row = out.transferBreakdown![0];
      expect(row.consumedQty).toBe(splitIsin === 'SRC' ? 2 : 20);
      expect(row.sourceCostPerUnit).toBe(splitIsin === 'SRC' ? 50 : 5);
      expect(row.targetQty).toBe(splitIsin === 'TGT' ? 4 : 40);
      expect(row.targetCostPerUnit).toBe(splitIsin === 'TGT' ? 25 : 2.5);
      expect(out.costBasis).toBe(before[0].transactions[0].costBasis);
      expect(incoming.costBasis).toBe(before[1].transactions[0].costBasis);
      expect(service.sellFromItem('TGT', '2025-03-01', 1, 30, 0).success).toBe(true);
      expect(service.getRawPortfolio()[1].transactions[1].costBasis).toBe(
        splitIsin === 'TGT' ? 25 : 2.5
      );
    }
  );

  it('rejects invalid ratios and missing transfer counterparts without mutating input', () => {
    const service = serviceFor([item('SRC', [lot('a', 10, 5)]), item('TGT', [])]);
    service.transferBetweenFunds('SRC', {
      date: '2025-02-01',
      sourceQtySold: 1,
      sourcePPU: 10,
      sourceOpAmount: 10,
      targetIsin: 'TGT',
      targetQtyReceived: 2,
      targetPPU: 5,
      targetOpAmount: 10,
    });
    const input = structuredClone(service.getRawPortfolio());
    input[1].transactions = [];
    const original = JSON.stringify(input);
    expect(() => splitPortfolio(input, 'SRC', 10, 1, false)).toThrow('linked transfer');
    expect(() => splitPortfolio(input, 'SRC', 0, 1, false)).toThrow();
    expect(() => splitPortfolio(input, 'SRC', 1, 1, false)).toThrow();
    expect(() =>
      splitPortfolio([item('ABC', [lot('a', 1, 1)])], 'ABC', 10000000, 1, false)
    ).toThrow('numeric range');
    expect(JSON.stringify(input)).toBe(original);
  });

  it('does not publish the split when backup or save fails', () => {
    const service = serviceFor(
      [item('ABC', [lot('a', 10, 5)])],
      vi.fn(() => {
        throw new Error('disk error');
      })
    );
    const before = JSON.stringify(service.getRawPortfolio());
    expect(() => service.applySplit('ABC', 10, 1, true)).toThrow('disk error');
    expect(JSON.stringify(service.getRawPortfolio())).toBe(before);
    expect(service.getPortfolio()!.items[0].numShares).toBe(10);
  });
});
