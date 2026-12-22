import { DecimalPipe } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';
import { form, FormField, min, required, validate } from '@angular/forms/signals';
import { IPortfolioItem } from '@interfaces/portfolio.interface';

export interface SplitRequest {
  oldShares: number;
  newShares: number;
}

interface ISplitFormModel {
  oldShares: number | null;
  newShares: number | null;
}

@Component({
  selector: 'app-split-modal',
  imports: [DecimalPipe, FormField],
  templateUrl: './split-modal.html',
  styleUrl: './split-modal.scss',
})
export class SplitModal {
  item = input.required<IPortfolioItem>();
  submitting = input(false);
  error = input('');
  save = output<SplitRequest>();
  cancel = output<void>();
  formModel = signal<ISplitFormModel>({
    oldShares: 10,
    newShares: 1,
  });
  splitForm = form(this.formModel, schema => {
    required(schema.oldShares);
    required(schema.newShares);
    min(schema.oldShares, 1);
    min(schema.newShares, 1);
    validate(schema, ({ value }) => {
      const { oldShares, newShares } = value();
      if (oldShares === null || newShares === null) return null;
      return Number.isSafeInteger(oldShares) &&
        Number.isSafeInteger(newShares) &&
        oldShares !== newShares
        ? null
        : { kind: 'ratio', message: 'Enter two different positive whole numbers.' };
    });
  });
  valid = computed(() => this.splitForm().valid());
  factor = computed(() => {
    const { oldShares, newShares } = this.formModel();
    return this.valid() ? newShares! / oldShares! : 0;
  });

  submit(): void {
    if (!this.valid() || this.submitting()) return;
    const { oldShares, newShares } = this.formModel();
    this.save.emit({
      oldShares: oldShares!,
      newShares: newShares!,
    });
  }
}
