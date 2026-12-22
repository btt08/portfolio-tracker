import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormField } from '@angular/forms/signals';
import { SplitModal } from './split-modal';

@Component({
  imports: [FormField],
  template: `
    <input type="number" [formField]="modal.splitForm.oldShares" />
    <input type="number" [formField]="modal.splitForm.newShares" />
  `,
})
class SplitFormHost {
  modal = new SplitModal();
}

describe('SplitModal', () => {
  it('uses the signal form to compute the ratio and emit the selected values', () => {
    const component = TestBed.runInInjectionContext(() => new SplitModal());
    expect(component.valid()).toBe(true);
    expect(15 * component.factor()).toBe(1.5);
    const requests: unknown[] = [];
    component.save.subscribe(value => requests.push(value));
    component.submit();
    expect(requests).toEqual([{ oldShares: 10, newShares: 1 }]);
    component.splitForm.newShares().value.set(10);
    expect(component.valid()).toBe(false);
    component.submit();
    expect(requests).toHaveLength(1);
  });

  it.each([
    [null, 1],
    [10, null],
    [0, 1],
    [10, -1],
    [1.5, 1],
    [10, 2.5],
    [10, 10],
    [Number.MAX_SAFE_INTEGER + 1, 1],
  ])('rejects invalid ratios %s → %s', (oldShares, newShares) => {
    const component = TestBed.runInInjectionContext(() => new SplitModal());
    component.formModel.set({ oldShares, newShares });
    expect(component.valid()).toBe(false);
    expect(component.factor()).toBe(0);
  });

  it('binds native number controls to the signal form', async () => {
    await TestBed.configureTestingModule({
      imports: [SplitFormHost],
    }).compileComponents();
    const fixture = TestBed.createComponent(SplitFormHost);
    fixture.detectChanges();
    await fixture.whenStable();
    const [oldShares, newShares] = fixture.nativeElement.querySelectorAll(
      'input'
    ) as NodeListOf<HTMLInputElement>;
    expect(oldShares.min).toBe('1');
    expect(newShares.min).toBe('1');
    expect(oldShares.required).toBe(true);
    expect(newShares.required).toBe(true);
    oldShares.value = '4';
    oldShares.dispatchEvent(new Event('input', { bubbles: true }));
    newShares.value = '2';
    newShares.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.modal.formModel()).toEqual({
      oldShares: 4,
      newShares: 2,
    });
    expect(fixture.componentInstance.modal.factor()).toBe(0.5);
    oldShares.value = '';
    oldShares.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.modal.valid()).toBe(false);
  });
});
