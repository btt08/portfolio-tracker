import { describe, expect, it } from 'vitest';
import { LotEditSchema, SplitSchema, TransferSchema } from './schemas';

describe('SplitSchema', () => {
  it('accepts reverse and forward ratios without a price adjustment option', () => {
    expect(SplitSchema.safeParse({ oldShares: 10, newShares: 1 }).success).toBe(true);
    expect(SplitSchema.safeParse({ oldShares: 1, newShares: 10 }).success).toBe(true);
    expect(SplitSchema.parse({ oldShares: 10, newShares: 1, adjustPrices: true })).toEqual({
      oldShares: 10,
      newShares: 1,
    });
  });

  it.each([
    { oldShares: 0, newShares: 1 },
    { oldShares: 1.5, newShares: 1 },
    { oldShares: 1, newShares: 1 },
    { oldShares: 10 },
  ])('rejects invalid requests: %j', payload => {
    expect(SplitSchema.safeParse(payload).success).toBe(false);
  });
});

describe('LotEditSchema', () => {
  it('validates editable lot data while ignoring any submitted ID', () => {
    const result = LotEditSchema.safeParse({
      id: 'changed-id',
      createdDate: '2026-01-01',
      qtyRemaining: 2,
      costPerUnit: 10,
      commission: 1,
      totalCost: 21,
      currency: 'EUR',
      exchangeRate: 1,
      transferDate: null,
      sourceIsin: null,
      sourceLotId: null,
      operationPPU: null,
      operationAmount: null,
      isTransfer: null,
    });

    expect(result.success).toBe(true);
    if (result.success) expect('id' in result.data).toBe(false);
  });
});

describe('TransferSchema', () => {
  it('accepts canonical operation fields', () => {
    const result = TransferSchema.safeParse({
      date: '2026-01-01',
      sourceQtySold: 10,
      sourcePPU: 10,
      sourceOpAmount: 100,
      targetIsin: 'TARGET',
      targetQtyReceived: 9.5,
      targetPPU: 10.52631579,
      targetOpAmount: 100,
    });

    expect(result.success).toBe(true);
  });

  it('rejects payload when canonical operation amounts are missing', () => {
    const result = TransferSchema.safeParse({
      date: '2026-01-01',
      sourceQtySold: 10,
      sourcePPU: 10,
      targetIsin: 'TARGET',
      targetQtyReceived: 9.5,
      targetPPU: 10.52631579,
    });

    expect(result.success).toBe(false);
  });

  it('rejects payload when operation amount difference exceeds tolerance', () => {
    const result = TransferSchema.safeParse({
      date: '2026-01-01',
      sourceQtySold: 10,
      sourcePPU: 10,
      sourceOpAmount: 100,
      targetIsin: 'TARGET',
      targetQtyReceived: 9.5,
      targetPPU: 10.52631579,
      targetOpAmount: 100.02,
    });

    expect(result.success).toBe(false);
  });

  it('rejects invalid payload values', () => {
    const result = TransferSchema.safeParse({
      date: '2026-01-01',
      sourceQtySold: -1,
      sourcePPU: 10,
      sourceOpAmount: 100,
      targetIsin: 'TARGET',
      targetQtyReceived: 9.5,
      targetPPU: 10.52631579,
      targetOpAmount: 100,
    });

    expect(result.success).toBe(false);
  });
});
