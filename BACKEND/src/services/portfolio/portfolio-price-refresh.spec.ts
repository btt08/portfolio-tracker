import { Page } from 'puppeteer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IStoredPortfolioItem } from '../../interfaces/portfolio.interface';
import priceScrapingService from '../price-scraping.service';
import { PortfolioRepository } from './portfolio-repository.service';
import { PortfolioService } from './portfolio.service';

function item(isin: string): IStoredPortfolioItem {
  return {
    isin,
    name: isin,
    type: 'Stock',
    link: '',
    currPrice: 10,
    prevPrice: 9,
    lots: [
      {
        id: `${isin}-lot`,
        createdDate: '2025-01-01',
        qtyRemaining: 2,
        costPerUnit: 5,
        totalCost: 10,
        commission: 0,
        currency: 'EUR',
        exchangeRate: 1,
      },
    ],
    priceUnit: 1,
    realizedPnl: 0,
    transactions: [],
  };
}
function setup(): PortfolioService {
  const repo = {
    portfolioExists: () => true,
    loadPortfolio: () => [item('STOCK'), item('OTHER')],
    save: vi.fn(),
    watch: vi.fn(),
  } as unknown as PortfolioRepository;
  vi.spyOn(priceScrapingService, 'createPage').mockResolvedValue({
    close: vi.fn(),
  } as unknown as Page);
  return new PortfolioService(repo, undefined, undefined, { autoPersist: false });
}
afterEach(() => vi.restoreAllMocks());

describe('required price refresh', () => {
  it('updates and remaps the stock even if another asset fails', async () => {
    const service = setup();
    vi.spyOn(priceScrapingService, 'getInvestingPrice').mockImplementation(async (_page, asset) => {
      if (asset.isin === 'OTHER') throw new Error('other quote unavailable');
      return { currPrice: 100, prevClose: 90 };
    });
    await expect(service.refreshPrices('STOCK')).resolves.toBeUndefined();
    expect(service.getPortfolio()!.items[0]).toMatchObject({ currPrice: 100, marketValue: 200 });
  });

  it('reports an unavailable stock quote as a refresh failure', async () => {
    const service = setup();
    vi.spyOn(priceScrapingService, 'getInvestingPrice').mockResolvedValue(null);
    await expect(service.refreshPrices('STOCK')).rejects.toThrow('No updated price');
    expect(service.getPortfolio()!.items[0].currPrice).toBe(10);
  });

  it('reports scraper errors for the required stock', async () => {
    const service = setup();
    vi.spyOn(priceScrapingService, 'getInvestingPrice').mockRejectedValue(new Error('offline'));
    await expect(service.refreshPrices('STOCK')).rejects.toThrow('offline');
  });
});
