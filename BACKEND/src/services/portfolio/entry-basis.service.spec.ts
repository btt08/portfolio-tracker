import { describe, expect, it } from 'vitest';
import { ILot, IStoredPortfolioItem, ITransaction } from '../../interfaces/portfolio.interface';
import { entryCostForLot, pooledEntryCost } from './entry-basis.service';
import { PortfolioMapperService } from './portfolio-mapper.service';

const lot: ILot = {
  id: 'target-transfer-1',
  createdDate: '2024-01-01',
  qtyRemaining: 3,
  costPerUnit: 10,
  totalCost: 30,
  commission: 0,
  currency: 'EUR',
  exchangeRate: 1,
  isTransfer: true,
  transferDate: '2025-01-01',
  sourceIsin: 'SRC',
  sourceLotId: 'source',
  operationPPU: 15,
  operationAmount: 80,
};

const transaction: ITransaction = {
  id: 'transfer',
  type: 'transfer_in',
  date: '2025-01-01',
  qty: 5,
  pricePerUnit: 15,
  costBasis: 50,
  proceeds: 0,
  commission: 0,
  realizedPnl: 0,
  counterpartyIsin: 'SRC',
  lotsConsumed: [],
  transferBreakdown: [
    {
      sourceLotId: 'source',
      sourceCreatedDate: '2024-01-01',
      sourceCostPerUnit: 10,
      consumedQty: 5,
      consumedFiscalCost: 50,
      targetQty: 5,
      targetCostPerUnit: 10,
      operationAmount: 80,
    },
  ],
};

const item: IStoredPortfolioItem = {
  isin: 'TGT',
  name: 'Target',
  type: 'Fund',
  link: '',
  currPrice: 0,
  prevPrice: 0,
  lots: [lot],
  priceUnit: 1,
  realizedPnl: 0,
  transactions: [transaction],
};

describe('entryCostForLot', () => {
  it('uses the original transfer amount and quantity, not the full amount or quoted PPU', () => {
    expect(entryCostForLot(lot, item)).toBe(48);
  });

  it('does not guess when old transfers match ambiguously or have incomplete data', () => {
    expect(entryCostForLot(lot, { ...item, transactions: [transaction, transaction] })).toBeNull();
    expect(entryCostForLot({ ...lot, operationAmount: undefined }, item)).toBeNull();
    expect(entryCostForLot({ ...lot, currency: 'USD' }, item)).toBeNull();
  });

  it('uses the explicit target lot link even when an older match also exists', () => {
    const linked = {
      ...transaction,
      transferBreakdown: [{ ...transaction.transferBreakdown![0], targetLotId: lot.id }],
    };
    expect(entryCostForLot(lot, { ...item, transactions: [transaction, linked] })).toBe(48);
  });
});

function txn(
  id: string,
  type: ITransaction['type'],
  date: string,
  qty: number,
  amount: number
): ITransaction {
  return {
    id,
    type,
    date,
    qty,
    pricePerUnit: 0,
    costBasis: amount,
    proceeds: 0,
    commission: 0,
    realizedPnl: 0,
    lotsConsumed: [],
    ...(type === 'transfer_in' ? { operationAmount: amount } : {}),
  };
}

function poolItem(quantity: number, transactions: ITransaction[]): IStoredPortfolioItem {
  return {
    ...item,
    lots: [
      {
        id: 'held',
        createdDate: '2025-01-01',
        qtyRemaining: quantity,
        costPerUnit: 1,
        totalCost: quantity,
        commission: 0,
        currency: 'EUR',
        exchangeRate: 1,
      },
    ],
    transactions,
  };
}

describe('pooledEntryCost', () => {
  it('uses the moving average on disposal and reweights after a later purchase', () => {
    const transactions = [
      txn('b1', 'buy', '2025-01-01', 10, 100),
      txn('b2', 'buy', '2025-02-01', 10, 200),
      txn('sale', 'sell', '2025-03-01', 5, 0),
      txn('b3', 'buy', '2025-04-01', 5, 100),
    ];
    const input = poolItem(20, transactions);
    const before = JSON.stringify(input);
    expect(pooledEntryCost(input)).toBeCloseTo(325);
    expect(JSON.stringify(input)).toBe(before);
  });

  it('uses incoming operation amounts, removes outgoing shares proportionally, and resets when empty', () => {
    const transactions = [
      txn('b1', 'buy', '2025-01-01', 10, 100),
      txn('in', 'transfer_in', '2025-02-01', 10, 300),
      txn('out', 'transfer_out', '2025-03-01', 5, 0),
      txn('sell', 'sell', '2025-04-01', 15, 0),
      txn('b2', 'buy', '2025-05-01', 4, 80),
    ];
    expect(pooledEntryCost(poolItem(15, transactions.slice(0, 3)))).toBe(300);
    expect(pooledEntryCost(poolItem(0, transactions.slice(0, 4)))).toBe(0);
    expect(pooledEntryCost(poolItem(4, transactions))).toBe(80);
  });

  it('sorts by day and preserves recorded order on the same day', () => {
    const input = poolItem(10, [
      txn('later', 'buy', '2025-02-01', 5, 100),
      txn('first', 'buy', '2025-01-01', 10, 100),
      txn('sale', 'sell', '2025-02-01', 5, 0),
    ]);
    // The later buy was recorded before the same-day sale: (100 + 100) * 10 / 15.
    expect(pooledEntryCost(input)).toBeCloseTo(200 * (10 / 15));
  });

  it('refuses incomplete, inconsistent, ambiguous, or non-EUR histories', () => {
    const base = [txn('buy', 'buy', '2025-01-01', 10, 100)];
    expect(pooledEntryCost(poolItem(5, base))).toBeNull();
    expect(
      pooledEntryCost(poolItem(0, [...base, txn('sale', 'sell', '2025-02-01', 11, 0)]))
    ).toBeNull();
    expect(pooledEntryCost(poolItem(10, [base[0], base[0]]))).toBeNull();
    expect(pooledEntryCost(poolItem(10, [{ ...base[0], date: 'invalid' }]))).toBeNull();
    expect(
      pooledEntryCost(
        poolItem(10, [
          { ...txn('in', 'transfer_in', '2025-01-01', 10, 100), operationAmount: undefined },
        ])
      )
    ).toBeNull();
    const foreign = poolItem(10, base);
    foreign.lots[0].currency = 'USD';
    expect(pooledEntryCost(foreign)).toBeNull();
  });

  it('reproduces the bank average while leaving the fiscal FIFO values unchanged', () => {
    const input = poolItem(132.85, [
      txn('b1', 'buy', '2025-01-01', 72.3, 999.95),
      txn('b2', 'buy', '2025-02-01', 6.99, 100),
      txn('b3', 'buy', '2025-03-01', 128.56, 1998.34),
      txn('out', 'transfer_out', '2025-04-01', 75, 0),
    ]);
    input.currPrice = 18.328;
    input.lots = [
      { ...input.lots[0], id: 'old', qtyRemaining: 0, costPerUnit: 999.95 / 72.3, totalCost: 0 },
      {
        ...input.lots[0],
        id: 'partial',
        qtyRemaining: 4.29,
        costPerUnit: 100 / 6.99,
        totalCost: 61.373390558,
      },
      {
        ...input.lots[0],
        id: 'remaining',
        qtyRemaining: 128.56,
        costPerUnit: 1998.34 / 128.56,
        totalCost: 1998.34,
      },
    ];
    const original = JSON.stringify(input);
    const portfolio = new PortfolioMapperService().mapStoredToPortfolio([input]);
    const mapped = portfolio.items[0];
    expect(mapped.entryMetrics!.totalInvested).toBeCloseTo(1980.3118907866, 6);
    expect(mapped.entryMetrics!.totalChangeEUR).toBeCloseTo(454.5629092134, 6);
    expect(mapped.entryMetrics!.totalChangePerc).toBeCloseTo(22.95410694, 6);
    expect(mapped.totalInvested).toBeCloseTo(2059.713390558, 6);
    expect(mapped.totalChangeEUR).toBeCloseTo(375.161409442, 6);
    expect(portfolio.summary.portfolioInvested).toBeCloseTo(mapped.totalInvested, 6);
    expect(JSON.stringify(input)).toBe(original);
    expect(mapped.lots.reduce((sum, lot) => sum + (lot.entryMetrics?.cost ?? 0), 0)).toBeCloseTo(
      mapped.entryMetrics!.totalInvested,
      6
    );
  });

  it('does not fall back to fiscal lots when a disposal history is incomplete', () => {
    const input = poolItem(5, [txn('sale', 'sell', '2025-02-01', 5, 0)]);
    const mapped = new PortfolioMapperService().mapStoredToPortfolio([input]).items[0];
    expect(mapped.entryMetrics).toBeNull();
    expect(mapped.lots[0].entryMetrics).toBeNull();
    expect(mapped.totalInvested).toBe(5);
  });

  it('keeps the legacy lot calculation for funds without recorded disposals', () => {
    const input = poolItem(5, []);
    const mapped = new PortfolioMapperService().mapStoredToPortfolio([input]).items[0];
    expect(mapped.entryMetrics!.totalInvested).toBe(5);
    expect(mapped.lots[0].entryMetrics!.cost).toBe(5);
  });

  it('does not guess exchange rates for foreign funds with disposals', () => {
    const input = poolItem(5, [
      txn('buy', 'buy', '2025-01-01', 10, 100),
      txn('sale', 'sell', '2025-02-01', 5, 0),
    ]);
    input.lots[0].currency = 'USD';
    input.lots[0].exchangeRate = 0.9;
    const mapped = new PortfolioMapperService().mapStoredToPortfolio([input]).items[0];
    expect(mapped.entryMetrics).toBeNull();
    expect(mapped.lots[0].entryMetrics).toBeNull();
    expect(mapped.totalInvested).toBe(4.5);
  });
});
