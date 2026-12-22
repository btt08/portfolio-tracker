import { DecimalPipe } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IPortfolioItem } from '@interfaces/portfolio.interface';
import { Button } from '../../buttons/button/button';

export interface SplitRequest {
  oldShares: number;
  newShares: number;
  adjustPrices: boolean;
}

@Component({
  selector: 'app-split-modal',
  imports: [Button, DecimalPipe, FormsModule],
  templateUrl: './split-modal.html',
  styleUrl: './split-modal.scss',
})
export class SplitModal {
  item = input.required<IPortfolioItem>();
  submitting = input(false);
  error = input('');
  save = output<SplitRequest>();
  cancel = output<void>();
  oldShares = signal<number | null>(10);
  newShares = signal<number | null>(1);
  adjustPrices = signal(false);

  valid = computed(() => {
    const old = this.oldShares();
    const next = this.newShares();
    return (
      old !== null &&
      next !== null &&
      Number.isSafeInteger(old) &&
      Number.isSafeInteger(next) &&
      old > 0 &&
      next > 0 &&
      old !== next &&
      Number.isFinite(next / old) &&
      next / old > 0
    );
  });
  factor = computed(() => (this.valid() ? this.newShares()! / this.oldShares()! : 0));

  submit(): void {
    if (!this.valid() || this.submitting()) return;
    this.save.emit({
      oldShares: this.oldShares()!,
      newShares: this.newShares()!,
      adjustPrices: this.adjustPrices(),
    });
  }
}
