export interface IRecord {
  orderDate: string;
  executionDate: string;
  type: string;
  numShares: number;
  pricePerShare: number;
  commission: number;
  transferTo?: string;
  transferFrom?: string;
  totalCost?: number;
  date?: string;
  originalTotalCost?: number;
}

export interface IRawPortfolioItem {
  name: string;
  isin: string;
  type: string;
  link: string;
  prevPrice: number;
  currPrice: number;
  records: IRecord[];
}

export interface IItemMap {
  raw: IRawPortfolioItem;
  lots: ILot[];
  realizedPnl: number;
}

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
}

export interface IEntryLotMetrics {
  cost: number;
  pnl: number;
  pnlPerc: number;
}

export interface IEntryItemMetrics {
  totalInvested: number;
  avgPrice: number;
  totalChangeEUR: number;
  totalChangePerc: number;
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
  lots: (ILot & { entryMetrics: IEntryLotMetrics | null })[];
  realizedPnl: number;
  unrealizedPnl: number;
  totalPnl: number;
  transactions: ITransaction[];
  portfolioPerc: number;
  isExcluded: boolean;
  entryMetrics: IEntryItemMetrics | null;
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

export interface ILotConsumed {
  lotId: string;
  qty: number;
  costPerUnit: number;
}

export interface IAvailableQty {
  activeLots: ILot[];
  totalAvailable: number;
}

export interface ITransaction {
  id: string;
  lotId?: string;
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

export interface IStoredPortfolioItem {
  order?: number;
  isin: string;
  name: string;
  type: string;
  link: string;
  prevPrice: number;
  currPrice: number;
  priceUpdateDate?: string;
  lots: ILot[];
  priceUnit: number;
  realizedPnl: number;
  transactions: ITransaction[];
}

export interface ITransferData {
  date: string;
  sourceQtySold: number;
  sourcePPU: number;
  sourceOpAmount: number;
  targetIsin: string;
  targetQtyReceived: number;
  targetPPU: number;
  targetOpAmount: number;
}

export interface ISourceTranche {
  sourceLotId: string;
  sourceCreatedDate: string;
  sourceCostPerUnit: number;
  consumedQty: number;
  consumedFiscalCost: number;
  sourceCurrency: string;
  sourceExchangeRate: number;
}

export interface IPortfolioId {
  isin: string;
  name: string;
}
