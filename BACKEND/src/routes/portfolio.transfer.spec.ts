import express from 'express';
import { AddressInfo } from 'node:net';
import { describe, expect, it, vi } from 'vitest';
import type { IStoredPortfolioItem, ITransferData } from '../interfaces/portfolio.interface';
import type { PortfolioRepository } from '../services/portfolio/portfolio-repository.service';
import type { PortfolioService } from '../services/portfolio/portfolio.service';
import router from './portfolio.route';

const state = vi.hoisted(() => ({ service: null as PortfolioService | null }));
vi.mock('../services/portfolio/portfolio.service', () => ({
  default: {
    transferBetweenFunds: (isin: string, data: ITransferData) =>
      state.service!.transferBetweenFunds(isin, data),
    getPortfolio: () => state.service!.getPortfolio(),
  },
}));

function item(isin: string, type: string): IStoredPortfolioItem {
  return {
    isin,
    name: isin,
    type,
    link: '',
    prevPrice: 0,
    currPrice: 0,
    priceUnit: 1,
    realizedPnl: 0,
    transactions: [],
    lots:
      isin === 'SRC'
        ? [
            {
              id: 'lot',
              createdDate: '2025-01-01',
              qtyRemaining: 5,
              costPerUnit: 10,
              commission: 0,
              totalCost: 50,
              currency: 'EUR',
              exchangeRate: 1,
            },
          ]
        : [],
  };
}

describe('POST /api/portfolio/:isin/transfer', () => {
  it.each([
    ['Stock', 'Fund', 'Source'],
    ['ETF', 'Fund', 'Source'],
    ['Fund', 'Stock', 'Target'],
    ['Fund', 'ETF', 'Target'],
    ['fund', 'FUND', null],
  ])('handles %s to %s', async (sourceType, targetType, errorSide) => {
    const { PortfolioService: Service } = await vi.importActual<
      typeof import('../services/portfolio/portfolio.service')
    >('../services/portfolio/portfolio.service');
    const save = vi.fn();
    const repo = {
      portfolioExists: () => true,
      loadPortfolio: () => [item('SRC', sourceType), item('TGT', targetType)],
      save,
      watch: () => undefined,
    } as unknown as PortfolioRepository;
    const service = new Service(repo, undefined, undefined, { autoPersist: false });
    state.service = service;
    const before = structuredClone(service.getRawPortfolio());
    const app = express();
    app.use('/api/portfolio', express.json(), router);
    const server = app.listen(0, '127.0.0.1');
    try {
      await new Promise<void>(resolve => server.once('listening', resolve));
      const { port } = server.address() as AddressInfo;
      const response = await fetch(`http://127.0.0.1:${port}/api/portfolio/SRC/transfer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: '2025-02-01',
          sourceQtySold: 1,
          sourcePPU: 12,
          sourceOpAmount: 12,
          targetIsin: 'TGT',
          targetQtyReceived: 1,
          targetPPU: 12,
          targetOpAmount: 12,
        }),
      });
      const body = (await response.json()) as { success: boolean; message?: string };
      if (errorSide) {
        expect(response.status).toBe(400);
        expect(body.success).toBe(false);
        expect(body.message).toContain(`${errorSide} item must be a fund`);
        expect(service.getRawPortfolio()).toEqual(before);
        expect(save).not.toHaveBeenCalled();
      } else {
        expect(response.status).toBe(200);
        expect(body.success).toBe(true);
        expect(service.getRawPortfolio()[0].lots[0].qtyRemaining).toBe(4);
        expect(save).toHaveBeenCalledOnce();
      }
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close(error => (error ? reject(error) : resolve()))
      );
      state.service = null;
    }
  });
});
