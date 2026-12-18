import { Injectable } from '@angular/core';
import {
  IPortfolioItem,
  IGroupedPortfolioItem,
} from 'app/interfaces/portfolio.interface';
import { TSortKey, TSortDir } from 'app/types/shares-table.types';

type DisplayMetric = 'totalInvested' | 'avgPrice' | 'totalChangeEUR' | 'totalChangePerc';

export function displayMetric(
  item: IPortfolioItem,
  key: DisplayMetric,
  showFiscal: boolean
): number | null {
  const entry = !showFiscal && item.type.toLowerCase() === 'fund';
  if (entry && !item.entryMetrics) return null;
  const metrics = entry ? item.entryMetrics! : item;
  // The table shows average cost per share in EUR, not the native-currency avgPrice.
  return key === 'avgPrice'
    ? item.numShares
      ? metrics.totalInvested / item.numShares
      : 0
    : metrics[key];
}

export function compareItems(
  a: IPortfolioItem,
  b: IPortfolioItem,
  key: TSortKey,
  dir: TSortDir,
  showFiscal: boolean
): number {
  const displayKeys: TSortKey[] = [
    'totalInvested',
    'avgPrice',
    'totalChangeEUR',
    'totalChangePerc',
  ];
  const aVal = displayKeys.includes(key)
    ? displayMetric(a, key as DisplayMetric, showFiscal)
    : a[key];
  const bVal = displayKeys.includes(key)
    ? displayMetric(b, key as DisplayMetric, showFiscal)
    : b[key];
  if (aVal == null) return bVal == null ? 0 : 1;
  if (bVal == null) return -1;
  const result =
    typeof aVal === 'number' && typeof bVal === 'number'
      ? aVal - bVal
      : String(aVal).localeCompare(String(bVal));
  return dir === 'asc' ? result : -result;
}

@Injectable({
  providedIn: 'root',
})
export class PortfolioUtilsService {
  mapItemsToGroups(
    items: IPortfolioItem[],
    sortKey: TSortKey | null,
    sortDir: TSortDir,
    showFiscal = true
  ): IGroupedPortfolioItem[] {
    const groups = new Map<string, IGroupedPortfolioItem>();

    for (const item of items) {
      const type = item.type || 'Other';
      if (!groups.has(type)) {
        groups.set(type, this.getDefaultGroupedPortfolioItem(type));
      }
      const g = groups.get(type)!;
      g.items.push(item);
      g.weight += item.isExcluded ? 0 : item.portfolioPerc;
      g.marketValue += item.marketValue;
      const invested = displayMetric(item, 'totalInvested', showFiscal);
      g.invested =
        g.invested === null || invested === null ? null : g.invested + invested;
      g.dailyChangeEUR += item.dailyChangeEUR;
    }

    if (sortKey) {
      for (const g of groups.values()) {
        g.items.sort((a, b) => compareItems(a, b, sortKey, sortDir, showFiscal));
      }
    }

    return [...groups.values()].map(g => {
      g.dailyChangeEUR = g.items.reduce((sum, i) => sum + i.dailyChangeEUR, 0);
      const prevMarketValue = g.marketValue - g.dailyChangeEUR;
      g.dailyChangePerc = prevMarketValue
        ? (g.dailyChangeEUR / prevMarketValue) * 100
        : 0;
      g.totalChangeEUR = g.invested === null ? null : g.marketValue - g.invested;
      g.totalChangePerc =
        g.invested === null
          ? null
          : g.invested
            ? (g.totalChangeEUR! / g.invested) * 100
            : 0;
      return g;
    });
  }

  getDefaultGroupedPortfolioItem(
    type: string = '',
    items: IPortfolioItem[] = []
  ): IGroupedPortfolioItem {
    return {
      type: type,
      items: items,
      hide: false,
      weight: 0,
      marketValue: 0,
      invested: 0,
      dailyChangeEUR: 0,
      dailyChangePerc: 0,
      totalChangeEUR: 0,
      totalChangePerc: 0,
    };
  }
}
