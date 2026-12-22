import configService from '../config.service';
import currencyService from '../currency/currency.service';
import { SafeMath } from '../safe-math/safe-math.service';
import { entryCostForLot, pooledEntryCost } from './entry-basis.service';
import {
  IPortfolio,
  IPortfolioItem,
  IPortfolioSummary,
  IStoredPortfolioItem,
} from '../../interfaces/portfolio.interface';

export class PortfolioMapperService {
  private excludedIsins: string[] = configService.excludedIsins;

  mapStoredToPortfolio(storedData: IStoredPortfolioItem[]): IPortfolio {
    const mappedItems = storedData.map(item => this.mapStoredItemToPortfolioItem(item));

    const { totalInvested, marketValue, prevMarketValue, realizedPnl, unrealizedPnl } =
      this.aggregatePortfolioTotals(mappedItems);

    mappedItems.forEach(item => {
      item.portfolioPerc = marketValue === 0 ? 0 : (item.marketValue * 100) / marketValue;
    });

    const summary: IPortfolioSummary = {
      portfolioInvested: totalInvested,
      portfolioMarketValue: marketValue,
      portfolioChangeEUR: SafeMath.subtract(marketValue, totalInvested),
      portfolioChangePerc: this.calcPercChange(totalInvested, marketValue),
      portfolioDailyChangeEUR: SafeMath.subtract(marketValue, prevMarketValue),
      portfolioDailyChangePerc: this.calcPercChange(prevMarketValue, marketValue),
      portfolioRealizedPnl: realizedPnl,
      portfolioTotalPnl: SafeMath.add(realizedPnl, unrealizedPnl),
    };

    return { summary, items: mappedItems };
  }

  private aggregatePortfolioTotals(items: IPortfolioItem[]) {
    let totalInvested = 0;
    let marketValue = 0;
    let prevMarketValue = 0;
    let realizedPnl = 0;
    let unrealizedPnl = 0;

    for (const item of items) {
      realizedPnl = SafeMath.add(realizedPnl, item.realizedPnl);
      if (this.excludedIsins.includes(item.isin)) continue;
      totalInvested = SafeMath.add(totalInvested, item.totalInvested);
      marketValue = SafeMath.add(marketValue, item.marketValue);
      prevMarketValue = SafeMath.add(
        prevMarketValue,
        SafeMath.subtract(item.marketValue, item.dailyChangeEUR)
      );
      unrealizedPnl = SafeMath.add(unrealizedPnl, item.unrealizedPnl);
    }

    return { totalInvested, marketValue, prevMarketValue, realizedPnl, unrealizedPnl };
  }

  private mapStoredItemToPortfolioItem(stored: IStoredPortfolioItem): IPortfolioItem {
    const priceUnit = stored.priceUnit || 1;
    const normalizedCurrPrice = SafeMath.divide(stored.currPrice || 0, priceUnit);
    const normalizedPrevPrice = SafeMath.divide(stored.prevPrice || 0, priceUnit);

    // Keep display-only entry metrics separate from the fiscal totals below.
    let numShares = 0;
    let totalInvested = 0;
    let totalWithoutExchRate = 0;
    let marketValue = 0;
    let prevMarketValue = 0;
    let unrealizedPnl = 0;
    let entryInvested = 0;
    let entryWithoutExchangeRate = 0;
    let entryAvailable = true;
    const isFund = stored.type.toLowerCase() === 'fund';
    const pooledCost = isFund ? pooledEntryCost(stored) : null;
    const hasDisposals = (stored.transactions || []).some(
      transaction => transaction.type === 'sell' || transaction.type === 'transfer_out'
    );
    const heldQuantity = stored.lots.reduce((sum, lot) => sum + lot.qtyRemaining, 0);
    const lots = stored.lots.map(lot => {
      const entryCost =
        lot.qtyRemaining <= 0
          ? null
          : pooledCost !== null && heldQuantity > 0
            ? (pooledCost * lot.qtyRemaining) / heldQuantity
            : isFund && hasDisposals
              ? null
              : entryCostForLot(lot, stored);
      if (lot.qtyRemaining > 0 && entryCost === null) entryAvailable = false;
      if (entryCost === null) return { ...lot, entryMetrics: null };
      const lotValue = SafeMath.multiply(lot.qtyRemaining, normalizedCurrPrice);
      const pnl = SafeMath.subtract(lotValue, entryCost);
      entryInvested = SafeMath.add(
        entryInvested,
        SafeMath.multiply(entryCost, lot.exchangeRate || 1)
      );
      entryWithoutExchangeRate = SafeMath.add(entryWithoutExchangeRate, entryCost);
      return {
        ...lot,
        entryMetrics: { cost: entryCost, pnl, pnlPerc: entryCost ? (pnl / entryCost) * 100 : 0 },
      };
    });

    for (const lot of stored.lots) {
      if (lot.qtyRemaining <= 0) continue;
      const costPerUnit = lot.costPerUnit || 0;
      const currExchRate = currencyService.getExchangeRateForCurrency(lot.currency);
      const lotFiscalCost = lot.totalCost ?? SafeMath.multiply(lot.qtyRemaining, costPerUnit);
      const lotFiscalCostInEur = SafeMath.multiply(lotFiscalCost, lot.exchangeRate || 1);
      const lotMarketValue = SafeMath.valuate(
        lot.qtyRemaining,
        normalizedCurrPrice,
        currExchRate || 1
      );

      numShares = SafeMath.add(numShares, lot.qtyRemaining);
      totalInvested = SafeMath.add(totalInvested, lotFiscalCostInEur);
      totalWithoutExchRate = SafeMath.add(totalWithoutExchRate, lotFiscalCost);
      marketValue = SafeMath.add(marketValue, lotMarketValue);
      prevMarketValue = SafeMath.add(
        prevMarketValue,
        SafeMath.valuate(lot.qtyRemaining, normalizedPrevPrice, currExchRate || 1)
      );

      unrealizedPnl = SafeMath.add(
        unrealizedPnl,
        SafeMath.subtract(lotMarketValue, lotFiscalCostInEur)
      );
    }
    // Pooled EUR costs are computed at fund level and allocated to lots only for display.
    if (pooledCost !== null) {
      entryInvested = pooledCost;
      entryWithoutExchangeRate = pooledCost;
    } else if (isFund && hasDisposals) {
      entryAvailable = false;
    }
    const avgPrice = numShares === 0 ? 0 : SafeMath.divide(totalWithoutExchRate, numShares);
    const realizedPnl = stored.realizedPnl || 0;

    return {
      order: stored.order ?? 0,
      isin: stored.isin,
      name: stored.name,
      type: stored.type,
      link: stored.link || '',
      numShares,
      totalInvested,
      marketValue,
      prevPrice: normalizedPrevPrice,
      currPrice: normalizedCurrPrice,
      avgPrice,
      dailyChangeEUR: SafeMath.subtract(marketValue, prevMarketValue),
      dailyChangePerc: this.calcPercChange(prevMarketValue, marketValue),
      totalChangeEUR: SafeMath.subtract(marketValue, totalInvested),
      totalChangePerc: this.calcPercChange(totalInvested, marketValue),
      lots,
      realizedPnl,
      unrealizedPnl,
      totalPnl: SafeMath.add(realizedPnl, unrealizedPnl),
      transactions: stored.transactions || [],
      portfolioPerc: 0,
      isExcluded: this.excludedIsins.includes(stored.isin),
      entryMetrics: entryAvailable
        ? {
            totalInvested: entryInvested,
            avgPrice: numShares ? SafeMath.divide(entryWithoutExchangeRate, numShares) : 0,
            totalChangeEUR: SafeMath.subtract(marketValue, entryInvested),
            totalChangePerc: this.calcPercChange(entryInvested, marketValue),
          }
        : null,
    };
  }

  private calcPercChange(prevValue: number, currentValue: number): number {
    return SafeMath.percChange(prevValue, currentValue);
  }

  private calcExchRateMultiplier(): number {
    const excRateCommPerc = configService.exchangeRateComissionPerc;
    return SafeMath.subtract(1, SafeMath.divide(excRateCommPerc, 100));
  }

  private applyExchRate(amount: number, exchRate: number): number {
    return SafeMath.multiply(amount, exchRate);
  }
}

const portfolioMapper = new PortfolioMapperService();
export default portfolioMapper;
