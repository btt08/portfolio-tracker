import { Component, computed, effect, input, output, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { form, FormField, required, min } from '@angular/forms/signals';
import { IPortfolioItem, ILot } from '@interfaces/portfolio.interface';
import { ILotFormModel, DEFAULTS } from '@interfaces/lot-form.interface';

@Component({
  selector: 'app-lot-form',
  imports: [DecimalPipe, FormField],
  templateUrl: './lot-form.html',
  styleUrls: ['./lot-form.scss'],
})
export class LotForm {
  item = input.required<IPortfolioItem>();
  lot = input<ILot | null>(null);
  submitting = input<boolean>(false);
  lotSubmit = output<ILot>();
  advanced = signal(false);

  formModel = signal<ILotFormModel>({ ...DEFAULTS });
  lotForm = form(this.formModel, schema => {
    required(schema.createdDate);
    required(schema.qtyRemaining);
    min(schema.qtyRemaining, 0.0001);
    required(schema.costPerUnit);
    min(schema.costPerUnit, 0.0001);
  });

  totalCost = computed(() => {
    const data = this.formModel();
    if (!data.qtyRemaining || !data.costPerUnit) return 0;
    return (
      Math.round((data.qtyRemaining * data.costPerUnit + (data.commission ?? 0)) * 100) /
      100
    );
  });

  isNonEur = computed(() => this.formModel().currency !== 'EUR');
  isEditing = computed(() => this.lot() !== null);

  constructor() {
    effect(() => {
      const currentLot = this.lot();
      if (!currentLot) return;
      this.advanced.set(false);
      this.formModel.set({
        createdDate: currentLot.createdDate.slice(0, 10),
        qtyRemaining: currentLot.qtyRemaining,
        costPerUnit: currentLot.costPerUnit,
        commission: currentLot.commission,
        currency: currentLot.currency,
        exchangeRate: currentLot.exchangeRate,
        totalCost: currentLot.totalCost,
        transferDate: currentLot.transferDate?.slice(0, 10) ?? '',
        sourceIsin: currentLot.sourceIsin ?? '',
        sourceLotId: currentLot.sourceLotId ?? '',
        operationPPU: currentLot.operationPPU ?? null,
        operationAmount: currentLot.operationAmount ?? null,
        isTransfer: currentLot.isTransfer ?? false,
      });
    });
  }

  isValid = computed(() => {
    return (
      this.lotForm.createdDate().valid() &&
      this.lotForm.qtyRemaining().valid() &&
      this.lotForm.costPerUnit().valid()
    );
  });

  submit(): void {
    const f = this.formModel();
    if (!f.createdDate || !f.qtyRemaining || !f.costPerUnit) return;
    if (this.isNonEur() && (!f.exchangeRate || f.exchangeRate <= 0)) return;
    if (this.advanced() && this.isEditing() && (f.totalCost === null || f.totalCost < 0))
      return;

    const totalCost = this.totalCost();
    const createdDate = new Date(f.createdDate).toISOString();
    const currentLot = this.lot();

    const lot: ILot = {
      id:
        currentLot?.id ?? `${this.item().isin}-${createdDate}-${this.item().lots.length}`,
      createdDate,
      qtyRemaining: f.qtyRemaining,
      costPerUnit: f.costPerUnit,
      commission: f.commission ?? 0,
      totalCost: this.advanced() && currentLot ? f.totalCost! : totalCost,
      currency: f.currency,
      exchangeRate: f.currency === 'EUR' ? 1 : f.exchangeRate!,
      ...(this.advanced() && currentLot
        ? {
            transferDate: f.transferDate
              ? new Date(f.transferDate).toISOString()
              : undefined,
            sourceIsin: f.sourceIsin || undefined,
            sourceLotId: f.sourceLotId || undefined,
            operationPPU: f.operationPPU ?? undefined,
            operationAmount: f.operationAmount ?? undefined,
            isTransfer: f.isTransfer,
          }
        : currentLot
          ? {
              transferDate: currentLot.transferDate,
              sourceIsin: currentLot.sourceIsin,
              sourceLotId: currentLot.sourceLotId,
              operationPPU: currentLot.operationPPU,
              operationAmount: currentLot.operationAmount,
              isTransfer: currentLot.isTransfer,
            }
          : {}),
    };

    this.lotSubmit.emit(lot);
    if (!currentLot) this.formModel.set({ ...DEFAULTS });
  }
}
