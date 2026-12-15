export interface ILotFormModel {
  createdDate: string;
  qtyRemaining: number | null;
  costPerUnit: number | null;
  commission: number | null;
  currency: string;
  exchangeRate: number | null;
  totalCost: number | null;
  transferDate: string;
  sourceIsin: string;
  sourceLotId: string;
  operationPPU: number | null;
  operationAmount: number | null;
  isTransfer: boolean;
}

export const DEFAULTS: ILotFormModel = {
  createdDate: '',
  qtyRemaining: null,
  costPerUnit: null,
  commission: null,
  currency: 'EUR',
  exchangeRate: 1,
  totalCost: null,
  transferDate: '',
  sourceIsin: '',
  sourceLotId: '',
  operationPPU: null,
  operationAmount: null,
  isTransfer: false,
};
