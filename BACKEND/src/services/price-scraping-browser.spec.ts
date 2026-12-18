import { beforeEach, describe, expect, it, vi } from 'vitest';
import puppeteer, { Browser } from 'puppeteer';
import { PriceScrapingService } from './price-scraping.service';

vi.mock('puppeteer', () => ({ default: { launch: vi.fn() } }));

function makeBrowser() {
  return {
    connected: true,
    userAgent: vi.fn(async () => 'HeadlessChrome/123'),
    newPage: vi.fn(async () => ({
      setViewport: vi.fn(async () => undefined),
      setUserAgent: vi.fn(async () => undefined),
      setExtraHTTPHeaders: vi.fn(async () => undefined),
      setRequestInterception: vi.fn(async () => undefined),
      on: vi.fn(),
    })),
    close: vi.fn(async () => undefined),
  };
}

describe('price scraper browser lifecycle', () => {
  beforeEach(() => vi.mocked(puppeteer.launch).mockReset());

  it('shares one browser across simultaneous price requests and closes it', async () => {
    const browser = makeBrowser();
    vi.mocked(puppeteer.launch).mockResolvedValue(browser as unknown as Browser);
    const service = new PriceScrapingService();
    await Promise.all(Array.from({ length: 10 }, () => service.createPage()));
    expect(puppeteer.launch).toHaveBeenCalledTimes(1);
    expect(browser.newPage).toHaveBeenCalledTimes(10);
    await service.closeBrowser();
    expect(browser.close).toHaveBeenCalledTimes(1);
  });

  it('allows a retry after browser launch fails', async () => {
    const browser = makeBrowser();
    vi.mocked(puppeteer.launch)
      .mockRejectedValueOnce(new Error('launch failed'))
      .mockResolvedValueOnce(browser as unknown as Browser);
    const service = new PriceScrapingService();
    await expect(service.createPage()).rejects.toThrow('launch failed');
    await expect(service.createPage()).resolves.toBeTruthy();
    await service.closeBrowser();
  });
});
