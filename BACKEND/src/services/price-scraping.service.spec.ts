import { describe, expect, it, vi } from 'vitest';
import { Page } from 'puppeteer';
import {
  isAllowedPriceUrl,
  isAllowedScraperRequest,
  PriceScrapingService,
} from './price-scraping.service';
import { IStoredPortfolioItem } from '../interfaces/portfolio.interface';

describe('price scraper URL restrictions', () => {
  it('accepts supported Investing HTTPS pages and rejects local, spoofed, credentialed and untrusted links', () => {
    for (const url of [
      'https://investing.com/funds/ie00bywycc39',
      'https://www.investing.com/funds/example',
      'https://es.investing.com/currencies/gbp-eur',
    ]) {
      expect(isAllowedPriceUrl(url)).toBe(true);
    }
    for (const url of [
      'http://investing.com/funds/a',
      'https://investing.com.evil.test/a',
      'https://investing.com@evil.test/a',
      'https://user@investing.com/a',
      'https://investing.com:444/a',
      'http://127.0.0.1:3000/',
      'http://localhost/',
      'file:///etc/passwd',
      'not a URL',
    ]) {
      expect(isAllowedPriceUrl(url)).toBe(false);
    }
  });

  it('restricts redirects and subresources, while allowing Investing assets', () => {
    expect(isAllowedScraperRequest('https://www.investing.com/funds/a', true)).toBe(true);
    expect(isAllowedScraperRequest('https://other.example/redirect', true)).toBe(false);
    expect(isAllowedScraperRequest('https://cdn.investing.com/script.js', false)).toBe(true);
    expect(isAllowedScraperRequest('https://cdn.investing.com.evil.test/script.js', false)).toBe(
      false
    );
    expect(isAllowedScraperRequest('http://127.0.0.1:3000/api/portfolio', false)).toBe(false);
    expect(isAllowedScraperRequest('file:///secret', false)).toBe(false);
  });

  it('never navigates to an unsafe saved portfolio or currency URL', async () => {
    const goto = vi.fn();
    const page = { goto } as unknown as Page;
    const service = new PriceScrapingService();
    expect(
      await service.getInvestingPrice(page, {
        name: 'Unsafe',
        link: 'http://127.0.0.1:3000',
      } as IStoredPortfolioItem)
    ).toBeNull();
    expect(await service.getExchangeRates(page, 'file:///secret')).toBeNull();
    expect(goto).not.toHaveBeenCalled();
  });
});
