import { Component, inject, input, output } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { IGroupedPortfolioItem } from 'app/interfaces/portfolio.interface';
import { UtilsService } from 'app/utils/utils.service';
import { Toggle } from '@components/buttons/toggle/toggle';

@Component({
  selector: 'app-group-header',
  imports: [DecimalPipe, Toggle],
  templateUrl: './group-header.html',
  styleUrls: ['./group-header.scss'],
})
export class GroupHeader {
  private utils = inject(UtilsService);
  group = input.required<IGroupedPortfolioItem>();
  isCollapsed = input<boolean>(false);
  showFiscalPnl = input<boolean>(false);
  onToggleVisibility = output<void>();

  isPositive(value: number | null | undefined): boolean {
    return (value ?? 0) > 0;
  }

  formatNumber(value: number | null | undefined): string {
    if (value === null || value === undefined) {
      return 'N/A';
    }
    return this.utils.formatNumber(value);
  }

  showFiscalFund(type: string): boolean {
    return this.showFiscalPnl() && type.toLowerCase() === 'fund';
  }

  toggleVisibility(): void {
    this.onToggleVisibility.emit();
  }
}
