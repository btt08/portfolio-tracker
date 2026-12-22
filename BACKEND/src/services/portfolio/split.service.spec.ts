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
  type: 'Stock',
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
    service.applySplit('ABC', 10, 1);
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
    expect([updated.currPrice, updated.prevPrice]).toEqual([12, 10]);
    expect(service.sellFromItem('ABC', '2025-03-01', 1, 120, 0).success).toBe(true);
    expect(service.getRawPortfolio()[0].transactions[1].costBasis).toBe(50);
    expect(before[0].lots[0].qtyRemaining).toBe(90);
  });

  it('supports forward and repeated splits without adjusting already-current quotes', () => {
    const input = [item('ABC', [lot('a', 15, 6)])];
    const reverse = splitPortfolio(input, 'ABC', 10, 1);
    expect(reverse[0].lots[0]).toMatchObject({ qtyRemaining: 1.5, costPerUnit: 60, totalCost: 90 });
    expect(reverse[0].currPrice).toBe(12);
    expect(reverse[0].prevPrice).toBe(10);
    const forward = splitPortfolio(reverse, 'ABC', 1, 10);
    expect(forward[0].lots[0]).toMatchObject({ qtyRemaining: 15, costPerUnit: 6, totalCost: 90 });
    expect([forward[0].currPrice, forward[0].prevPrice]).toEqual([12, 10]);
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
    service.applySplit('ABC', 4, 1);
    expect(service.getPortfolio()!.items[0].numShares).toBe(1.5);
    expect(service.getPortfolio()!.items[0].entryMetrics!.totalInvested).toBe(before);
    expect(service.getRawPortfolio()[0].transactions[0]).toMatchObject({
      qty: 2.25,
      costBasis: 99,
    });
  });

  it('leaves unrelated fund transfers untouched', () => {
    const source = { ...item('SRC', [lot('fund-lot', 10, 5)]), type: 'Fund' };
    const target = { ...item('TGT', []), type: 'Fund' };
    const service = serviceFor([item('ABC', [lot('stock-lot', 10, 5)]), source, target]);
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
    const before = structuredClone(service.getRawPortfolio());
    const result = splitPortfolio(before, 'ABC', 10, 1);
    expect(result[0].lots[0].qtyRemaining).toBe(1);
    expect(result.slice(1)).toEqual(before.slice(1));
  });

  it('rejects non-stock holdings and invalid ratios without mutating input', () => {
    const input = [item('ABC', [lot('a', 10, 5)])];
    const original = JSON.stringify(input);
    expect(() => splitPortfolio([{ ...input[0], type: 'Fund' }], 'ABC', 10, 1)).toThrow(
      'only supported for stocks'
    );
    expect(() => splitPortfolio([{ ...input[0], type: 'ETF' }], 'ABC', 10, 1)).toThrow(
      'only supported for stocks'
    );
    expect(() => splitPortfolio(input, 'ABC', 0, 1)).toThrow();
    expect(() => splitPortfolio(input, 'ABC', 1, 1)).toThrow();
    expect(() =>
      splitPortfolio([item('ABC', [lot('a', 1, 1)])], 'ABC', 10000000, 1)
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
    expect(() => service.applySplit('ABC', 10, 1)).toThrow('disk error');
    expect(JSON.stringify(service.getRawPortfolio())).toBe(before);
    expect(service.getPortfolio()!.items[0].numShares).toBe(10);
  });
});
