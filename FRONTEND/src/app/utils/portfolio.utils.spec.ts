import { describe, expect, it } from 'vitest';
import { IPortfolioItem } from '../interfaces/portfolio.interface';
import { compareItems, displayMetric, PortfolioUtilsService } from './portfolio.utils';

function item(overrides: Partial<IPortfolioItem> = {}): IPortfolioItem {
  return {
    isin: 'FUND',
    name: 'Fund',
    type: 'Fund',
    link: '',
    numShares: 10,
    totalInvested: 100,
    marketValue: 130,
    prevPrice: 12,
    currPrice: 13,
    avgPrice: 10,
    dailyChangeEUR: 10,
    dailyChangePerc: 8.33,
    totalChangeEUR: 30,
    totalChangePerc: 30,
    lots: [],
    realizedPnl: 0,
    unrealizedPnl: 30,
    totalPnl: 30,
    transactions: [],
    portfolioPerc: 50,
    isExcluded: false,
    entryMetrics: {
      totalInvested: 140,
      avgPrice: 14,
      totalChangeEUR: -10,
      totalChangePerc: -100 / 14,
    },
    ...overrides,
  };
}

describe('fund PnL display', () => {
  it('switches fund basis while preserving the original values and other asset types', () => {
    const fund = item();
    expect(displayMetric(fund, 'totalChangeEUR', false)).toBe(-10);
    expect(displayMetric(fund, 'avgPrice', false)).toBe(14);
    expect(displayMetric(fund, 'totalChangeEUR', true)).toBe(30);
    expect(displayMetric(item({ type: 'Stock' }), 'totalChangeEUR', false)).toBe(30);
    expect(fund.totalInvested).toBe(100);
  });

  it('sorts by the displayed basis and places unavailable values last', () => {
    const first = item();
    const second = item({
      isin: 'B',
      totalChangeEUR: 20,
      entryMetrics: {
        totalInvested: 100,
        avgPrice: 10,
        totalChangeEUR: 20,
        totalChangePerc: 20,
      },
    });
    const missing = item({ isin: 'M', entryMetrics: null });
    expect(
      [first, second, missing]
        .sort((a, b) => compareItems(a, b, 'totalChangeEUR', 'asc', false))
        .map(i => i.isin)
    ).toEqual(['FUND', 'B', 'M']);
    expect(
      [first, second]
        .sort((a, b) => compareItems(a, b, 'totalChangeEUR', 'asc', true))
        .map(i => i.isin)
    ).toEqual(['B', 'FUND']);
    expect(compareItems(missing, first, 'totalChangeEUR', 'desc', false)).toBeGreaterThan(
      0
    );
  });

  it('computes group totals from the selected basis and does not hide unavailable data', () => {
    const utils = new PortfolioUtilsService();
    const fund = item();
    const second = item({
      isin: 'B',
      marketValue: 70,
      entryMetrics: {
        totalInvested: 60,
        avgPrice: 6,
        totalChangeEUR: 10,
        totalChangePerc: 100 / 6,
      },
    });
    const group = utils.mapItemsToGroups([fund, second], null, 'asc', false)[0];
    expect(group.invested).toBe(200);
    expect(group.totalChangeEUR).toBe(0);
    expect(
      utils.mapItemsToGroups([fund, second], null, 'asc', true)[0].totalChangeEUR
    ).toBe(0);
    const missing = utils.mapItemsToGroups(
      [fund, item({ entryMetrics: null })],
      null,
      'asc',
      false
    )[0];
    expect(missing.invested).toBeNull();
    expect(missing.totalChangeEUR).toBeNull();
    expect(missing.totalChangePerc).toBeNull();
  });
});
