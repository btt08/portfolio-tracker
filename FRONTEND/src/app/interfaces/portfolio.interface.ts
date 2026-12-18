export interface ILot {
  id: string;
  createdDate: string;
  qtyRemaining: number;
  costPerUnit: number;
  commission: number;
  totalCost: number;
  currency: string;
  exchangeRate: number;
  transferDate?: string;
  sourceIsin?: string;
  sourceLotId?: string;
  operationPPU?: number;
  operationAmount?: number;
  isTransfer?: boolean;
  entryMetrics?: { cost: number; pnl: number; pnlPerc: number } | null;
}

export interface ILotConsumed {
  lotId: string;
  qty: number;
  costPerUnit: number;
}

export interface ITransaction {
  id: string;
  date: string;
  type: 'buy' | 'sell' | 'transfer_out' | 'transfer_in';
  qty: number;
  pricePerUnit: number;
  costBasis: number;
  proceeds: number;
  commission: number;
  realizedPnl: number;
  counterpartyIsin?: string;
  lotsConsumed: ILotConsumed[];
  operationAmount?: number;
  operationPPU?: number;
  transferBreakdown?: ITransferBreakdown[];
}

export interface ITransferBreakdown {
  sourceLotId: string;
  targetLotId?: string;
  sourceCreatedDate: string;
  sourceCostPerUnit: number;
  consumedQty: number;
  consumedFiscalCost: number;
  targetQty: number;
  targetCostPerUnit: number;
  operationAmount?: number;
}

export interface IPortfolioItem {
  order?: number;
  isin: string;
  name: string;
  type: string;
  link: string;
  numShares: number;
  totalInvested: number;
  marketValue: number;
  prevPrice: number;
  currPrice: number;
  avgPrice: number;
  dailyChangeEUR: number;
  dailyChangePerc: number;
  totalChangeEUR: number;
  totalChangePerc: number;
  lots: ILot[];
  realizedPnl: number;
  unrealizedPnl: number;
  totalPnl: number;
  transactions: ITransaction[];
  portfolioPerc: number;
  isExcluded: boolean;
  entryMetrics: {
    totalInvested: number;
    avgPrice: number;
    totalChangeEUR: number;
    totalChangePerc: number;
  } | null;
}

export interface IPortfolioSummary {
  portfolioInvested: number;
  portfolioMarketValue: number;
  portfolioChangeEUR: number;
  portfolioChangePerc: number;
  portfolioDailyChangeEUR: number;
  portfolioDailyChangePerc: number;
  portfolioRealizedPnl: number;
  portfolioTotalPnl: number;
}

export interface IPortfolio {
  items: IPortfolioItem[];
  summary: IPortfolioSummary;
}

export interface IGroupedPortfolioItem {
  type: string;
  items: IPortfolioItem[];
  hide: boolean;
  weight: number;
  invested: number | null;
  marketValue: number;
  dailyChangeEUR: number;
  dailyChangePerc: number;
  totalChangeEUR: number | null;
  totalChangePerc: number | null;
}

export interface IResponse {
  success: boolean;
  data: IPortfolio;
  message?: string;
}

export interface IPortfolioIds {
  success: boolean;
  data: IPortfolioId[];
  message?: string;
}

export interface IPortfolioId {
  isin: string;
  name: string;
}
