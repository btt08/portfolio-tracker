import puppeteer, { Browser, Page } from 'puppeteer';
import { setTimeout } from 'node:timers/promises';
import loggerService from './logger.service';
import configService from './config.service';
import { SafeMath } from './safe-math/safe-math.service';
import { IStoredPortfolioItem } from '../interfaces/portfolio.interface';

const NAVIGATION_HOSTS = new Set(['investing.com', 'www.investing.com', 'es.investing.com']);

/** Only explicitly supported HTTPS price pages may be opened as the main document. */
export function isAllowedPriceUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      NAVIGATION_HOSTS.has(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port
    );
  } catch {
    return false;
  }
}

/** Block cross-site and local-network requests, including redirects and subresources. */
export function isAllowedScraperRequest(value: string, isMainNavigation: boolean): boolean {
  if (isMainNavigation) return isAllowedPriceUrl(value);
  try {
    const url = new URL(value);
    if (url.protocol === 'data:' || url.protocol === 'blob:') return true;
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      (url.hostname === 'investing.com' || url.hostname.endsWith('.investing.com'))
    );
  } catch {
    return false;
  }
}

export interface IPriceData {
  prevClose: number;
  currPrice: number;
}

export class PriceScrapingService {
  private browser: Browser | null = null;
  private browserPromise: Promise<Browser> | null = null;

  private async ensureBrowser(): Promise<Browser> {
    if (this.browser?.connected) return this.browser;
    this.browser = null;
    if (!this.browserPromise) {
      this.browserPromise = puppeteer
        .launch(configService.puppeteerConfig)
        .then(browser => {
          this.browser = browser;
          return browser;
        })
        .finally(() => {
          this.browserPromise = null;
        });
    }
    return this.browserPromise;
  }

  async getInvestingPrice(page: Page, asset: IStoredPortfolioItem): Promise<IPriceData | null> {
    const { link, name } = asset;
    if (!isAllowedPriceUrl(link)) {
      loggerService.warn(`Unsupported price URL for ${name}`);
      return null;
    }
    await page.goto(link, { waitUntil: 'domcontentloaded' });
    const price: string[] = [];
    let attempts = 0;

    while (attempts < 5) {
      const priceEL = await page.$('#last_last');
      const changeEL = await page.$('#last_last + span');
      const altPriceEL = await page.$('[data-test="instrument-price-last"]');
      const altChangeEL = await page.$('[data-test="instrument-price-change"]');

      if (!priceEL && !changeEL && !altPriceEL && !altChangeEL) {
        await setTimeout(2000);
        attempts++;
      } else {
        if (priceEL) {
          price[0] = await page.evaluate((el: any) => el.textContent, changeEL);
          price[1] = await page.evaluate((el: any) => el.textContent, priceEL);
        } else {
          price[0] = await page.evaluate((el: any) => el.textContent, altChangeEL);
          price[1] = await page.evaluate((el: any) => el.textContent, altPriceEL);
        }
        break;
      }
    }

    if (price.length !== 2) {
      return null;
    }
    const parsedPrices = price.map(p => parseFloat(p.trim().replace(/,/g, '')));
    if (parsedPrices.some(p => isNaN(p))) {
      loggerService.warn('Invalid price data', { name, prices: price });
      return null;
    }

    return {
      prevClose: SafeMath.subtract(parsedPrices[1], parsedPrices[0]),
      currPrice: parsedPrices[1],
    };
  }

  async getExchangeRates(page: Page, link: string): Promise<number | null> {
    if (!isAllowedPriceUrl(link)) {
      loggerService.warn('Unsupported exchange-rate URL');
      return null;
    }
    await page.goto(link, { waitUntil: 'domcontentloaded' });
    const rateEL = await page.$('#last_last');
    const altRateEL = await page.$('[data-test="instrument-price-last"]');
    const rateText = rateEL
      ? await page.evaluate((el: any) => el.textContent, rateEL)
      : altRateEL
        ? await page.evaluate((el: any) => el.textContent, altRateEL)
        : null;

    if (!rateText) {
      loggerService.warn('Exchange rate not found', { link });
      return null;
    }

    const parsedRate = parseFloat(rateText.trim().replace(/,/g, ''));
    if (isNaN(parsedRate)) {
      loggerService.warn('Invalid exchange rate data', { link, rate: rateText });
      return null;
    }

    return parsedRate;
  }

  async createPage(): Promise<Page> {
    const browser = await this.ensureBrowser();
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720 });
    const userAgent = (await browser.userAgent()).replace('HeadlessChrome/', 'Chrome/');
    await page.setUserAgent({ userAgent });
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-US,en;q=0.9' });
    await page.setRequestInterception(true);
    page.on('request', request => {
      const mainNavigation = request.isNavigationRequest() && request.frame() === page.mainFrame();
      const action = isAllowedScraperRequest(request.url(), mainNavigation)
        ? request.continue()
        : request.abort('blockedbyclient');
      void action.catch(() => undefined); // A page may close while requests are in flight.
    });
    return page;
  }

  async closeBrowser(): Promise<void> {
    const browser = this.browserPromise ? await this.browserPromise : this.browser;
    if (browser) await browser.close();
    this.browser = null;
  }
}

const priceScrapingService = new PriceScrapingService();
export default priceScrapingService;
