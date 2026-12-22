import { TestBed } from '@angular/core/testing';
import { SplitModal } from './split-modal';

describe('SplitModal', () => {
  it('computes the ratio, validates inputs, and emits the chosen request', () => {
    const component = TestBed.runInInjectionContext(() => new SplitModal());
    expect(component.valid()).toBe(true);
    expect(15 * component.factor()).toBe(1.5);
    component.adjustPrices.set(true);
    const requests: unknown[] = [];
    component.save.subscribe(value => requests.push(value));
    component.submit();
    expect(requests).toEqual([{ oldShares: 10, newShares: 1, adjustPrices: true }]);
    component.newShares.set(10);
    expect(component.valid()).toBe(false);
    component.submit();
    expect(requests).toHaveLength(1);
  });
});
