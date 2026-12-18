import { describe, expect, it } from 'vitest';
import { ILot, IStoredPortfolioItem, ITransaction } from '../../interfaces/portfolio.interface';
import { entryCostForLot } from './entry-basis.service';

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
