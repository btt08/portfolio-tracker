import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { IPortfolio, IPortfolioItem, IResponse } from '@interfaces/portfolio.interface';
import { PortfolioRestService } from '@services/portfolio-rest';
import { PortfolioUtilsService } from 'app/utils/portfolio.utils';
import { SharesTable } from './shares-table';

describe('SharesTable split', () => {
  const stock = { isin: 'STOCK', type: 'Stock' } as IPortfolioItem;
  const split = { oldShares: 10, newShares: 1, adjustPrices: false };

  function setup() {
    const saved = new Subject<IResponse>();
    const refreshed = new Subject<IPortfolio>();
    const service = {
      applySplit: vi.fn(() => saved.asObservable()),
      refreshPortfolio: vi.fn(() => refreshed.asObservable()),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: PortfolioRestService, useValue: service },
        { provide: PortfolioUtilsService, useValue: {} },
      ],
    });
    const table = TestBed.runInInjectionContext(() => new SharesTable());
    const updates: IPortfolio[] = [];
    table.portfolioUpdated.subscribe(value => updates.push(value));
    return { table, service, saved, refreshed, updates };
  }

  it('only opens the split dialog for stocks', () => {
    const { table } = setup();
    table.openSplit({ ...stock, type: 'Fund' });
    expect(table.splitModalItem()).toBeNull();
    table.openSplit({ ...stock, type: 'ETF' });
    expect(table.splitModalItem()).toBeNull();
    table.openSplit(stock);
    expect(table.splitModalItem()).toBe(stock);
  });

  it('shows the saved portfolio immediately, then refreshes prices and publishes the result', () => {
    const { table, service, saved, refreshed, updates } = setup();
    const savedPortfolio = { items: [], summary: {} } as IPortfolio;
    const freshPortfolio = { items: [stock], summary: {} } as IPortfolio;
    table.openSplit(stock);
    table.applySplit(stock, split);
    expect(service.refreshPortfolio).not.toHaveBeenCalled();
    saved.next({ success: true, data: savedPortfolio });
    expect(updates).toEqual([savedPortfolio]);
    expect(table.splitModalItem()).toBeNull();
    expect(table.splitRefreshIsin()).toBe(stock.isin);
    expect(service.refreshPortfolio).toHaveBeenCalledOnce();
    expect(service.refreshPortfolio).toHaveBeenCalledWith(stock.isin);
    refreshed.next(freshPortfolio);
    expect(updates).toEqual([savedPortfolio, freshPortfolio]);
    expect(table.splitRefreshIsin()).toBeNull();
    expect(table.splitRefreshWarning()).toBeNull();
  });

  it('keeps the saved portfolio and warns separately if the refresh fails', () => {
    const { table, saved, refreshed, updates } = setup();
    const savedPortfolio = { items: [], summary: {} } as IPortfolio;
    table.applySplit(stock, split);
    saved.next({ success: true, data: savedPortfolio });
    refreshed.error(new Error('offline'));
    expect(updates).toEqual([savedPortfolio]);
    expect(table.splitRefreshIsin()).toBeNull();
    expect(table.splitRefreshWarning()?.message).toContain('Split saved');
  });

  it('does not refresh prices if saving fails', () => {
    const { table, service, saved } = setup();
    table.openSplit(stock);
    table.applySplit(stock, split);
    saved.error(new Error('save failed'));
    expect(service.refreshPortfolio).not.toHaveBeenCalled();
    expect(table.splitError()).toBe('save failed');
    expect(table.splitModalItem()).toBe(stock);
  });
});
