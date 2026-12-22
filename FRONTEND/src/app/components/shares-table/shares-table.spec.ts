/// <reference types="vite/client" />
import {
  NO_ERRORS_SCHEMA,
  ɵresolveComponentResources as resolveComponentResources,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IPortfolioItem } from '@interfaces/portfolio.interface';
import { PortfolioRestService } from '@services/portfolio-rest';
import { TransferForm } from '@forms/transfer/transfer-form';
import { SharesTable } from './shares-table';
import tableTemplate from './shares-table.html?raw';
import transferTemplate from '../forms/transfer/transfer-form.html?raw';

function item(isin: string, type: string): IPortfolioItem {
  return {
    isin,
    name: isin,
    type,
    link: '',
    numShares: 10,
    totalInvested: 100,
    marketValue: 100,
    prevPrice: 10,
    currPrice: 10,
    avgPrice: 10,
    dailyChangeEUR: 0,
    dailyChangePerc: 0,
    totalChangeEUR: 0,
    totalChangePerc: 0,
    lots: [],
    realizedPnl: 0,
    unrealizedPnl: 0,
    totalPnl: 0,
    transactions: [],
    portfolioPerc: 0,
    isExcluded: false,
    entryMetrics: null,
  };
}

describe('shares table transfers', () => {
  it('only renders transfer forms for funds and offers other funds as targets', async () => {
    await resolveComponentResources(async url => {
      if (url === './shares-table.html') {
        return tableTemplate;
      }
      if (url === './transfer-form.html') {
        return transferTemplate;
      }
      return '';
    });
    TestBed.overrideComponent(SharesTable, {
      set: {
        template: tableTemplate,
        templateUrl: undefined,
        styles: [],
        styleUrls: [],
        imports: [TransferForm],
        schemas: [NO_ERRORS_SCHEMA],
      },
    });
    TestBed.overrideComponent(TransferForm, {
      set: {
        template: transferTemplate,
        templateUrl: undefined,
        styles: [],
        styleUrls: [],
      },
    });
    await TestBed.configureTestingModule({
      imports: [SharesTable],
      providers: [{ provide: PortfolioRestService, useValue: {} }],
    }).compileComponents();

    // Vitest's TypeScript transform does not generate Angular's signal-input metadata.
    for (const [component, names] of [
      [SharesTable, ['data', 'allPortfolioItems', 'currencyData']],
      [
        TransferForm,
        [
          'allPortfolioItems',
          'sourceIsin',
          'maxShares',
          'portfolioItems',
          'submitting',
          'error',
        ],
      ],
    ] as const) {
      const def = (component as unknown as { ɵcmp: { inputs: Record<string, unknown> } })
        .ɵcmp;
      def.inputs = Object.fromEntries(names.map(name => [name, [name, 1, null]]));
    }

    const items = [
      item('SRC', 'Fund'),
      item('LOWER', 'fund'),
      item('MIXED', 'FuNd'),
      item('STOCK', 'Stock'),
      item('ETF', 'ETF'),
    ];
    const fixture = TestBed.createComponent(SharesTable);
    fixture.componentRef.setInput('data', items);
    fixture.componentRef.setInput('allPortfolioItems', items);
    fixture.componentRef.setInput('currencyData', []);
    fixture.componentInstance.expandedItems.set(new Set(items.map(i => i.isin)));
    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll(
      'tr.lots'
    ) as NodeListOf<HTMLElement>;
    expect(rows).toHaveLength(5);
    for (const [index, row] of Array.from(rows).entries()) {
      const form = row.querySelector('app-transfer-form');
      if (index >= 3) {
        expect(form).toBeNull();
      } else {
        expect(form).not.toBeNull();
        const values = Array.from(
          form!.querySelectorAll<HTMLOptionElement>('select option')
        ).map(option => option.value);
        expect(values).toEqual([
          '',
          'new',
          ...items
            .slice(0, 3)
            .filter(i => i.isin !== items[index].isin)
            .map(i => i.isin),
        ]);
      }
    }
  });
});
