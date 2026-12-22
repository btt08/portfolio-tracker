import { Router } from 'express';
import {
  addLotToItem,
  addPortfolioItem,
  applySplit,
  deleteLot,
  deletePortfolioItem,
  exportPortfolio,
  getPortfolio,
  getPortfolioIds,
  importPortfolio,
  refreshPortfolioPrices,
  reorderPortfolio,
  sellFromItem,
  transferBetweenFunds,
  updateLot,
} from '../controllers/portfolioController';
import { validate } from '../middlewares/validate';
import {
  LotSchema,
  LotEditSchema,
  PortfolioItemInputSchema,
  ReorderPortfolioSchema,
  SellSchema,
  SplitSchema,
  TransferSchema,
} from '../validation/schemas';

const router = Router();

router.get('/', getPortfolio);
router.post('/refresh', refreshPortfolioPrices);
router.get('/export', exportPortfolio);
router.get('/ids', getPortfolioIds);

router.post('/add', validate(PortfolioItemInputSchema), addPortfolioItem);
router.post('/import', importPortfolio);
router.post('/reorder', validate(ReorderPortfolioSchema), reorderPortfolio);
router.post('/:isin/add', validate(LotSchema), addLotToItem);
router.put('/:isin/:lotId', validate(LotEditSchema), updateLot);
router.post('/:isin/sell', validate(SellSchema), sellFromItem);
router.post('/:isin/split', validate(SplitSchema), applySplit);
router.post('/:isin/transfer', validate(TransferSchema), transferBetweenFunds);
router.delete('/:isin', deletePortfolioItem);
router.delete('/:isin/:lotId', deleteLot);

export default router;
