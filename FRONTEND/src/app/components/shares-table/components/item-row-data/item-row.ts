import { Component, input, model } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { IPortfolioItem } from 'app/interfaces/portfolio.interface';
import { Toggle } from 'app/components/buttons/toggle/toggle';
import { displayMetric } from 'app/utils/portfolio.utils';

@Component({
  selector: '[app-item-row]',
  imports: [DecimalPipe, Toggle],
  templateUrl: './item-row.html',
  styleUrls: ['./item-row.scss'],
})
export class ItemRow {
  item = input.required<IPortfolioItem>();
  fxRateToEur = input<number>(1);
  expandedItems = model.required<Set<string>>();
  reorderMode = input<boolean>(false);
  showFiscalPnl = input<boolean>(false);
  displayMetric = displayMetric;

  toEur(value: number): number {
    return value * this.fxRateToEur();
  }

  toggleExpand(isin: string): void {
    const current = new Set(this.expandedItems());
    if (current.has(isin)) {
      current.delete(isin);
    } else {
      current.add(isin);
    }
    this.expandedItems.set(current);
  }

  isExpanded(isin: string): boolean {
    return this.expandedItems().has(isin);
  }
}
