import { ILot } from '../../interfaces/portfolio.interface';
import { SafeMath } from '../safe-math/safe-math.service';

export class LotService {
  matchLots(lots: ILot[], qtyNeeded: number, onMatch: (matched: number, lot: ILot) => void) {
    // Transferred lots retain their original fiscal acquisition date but can be
    // appended after newer purchases. Never use storage order as FIFO order.
    const activeLots = lots.filter(lot => lot.qtyRemaining > 0);
    for (const lot of activeLots) {
      if (!Number.isFinite(Date.parse(lot.createdDate))) {
        throw new Error(`Invalid fiscal acquisition date for lot ${lot.id}`);
      }
    }
    const fifoLots = activeLots
      .map((lot, index) => ({ lot, index, date: Date.parse(lot.createdDate) }))
      .sort((a, b) => a.date - b.date || a.index - b.index);
    let qtyRemaining = qtyNeeded;
    for (const { lot } of fifoLots) {
      if (qtyRemaining <= 0) break;
      const matched = Math.min(qtyRemaining, lot.qtyRemaining);
      if (matched > 0) {
        onMatch(matched, lot);
        qtyRemaining = SafeMath.subtract(qtyRemaining, matched);
      }
    }
  }

  prorateFee(totalFee: number, matched: number, totalQty: number): number {
    return SafeMath.multiply(totalFee, SafeMath.divide(matched, totalQty));
  }
}

const lotService = new LotService();
export default lotService;
