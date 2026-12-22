import fs from 'fs';
import { IStoredPortfolioItem } from '../../interfaces/portfolio.interface';
import configService from '../config.service';
import loggerService from '../logger.service';
import { randomUUID } from 'crypto';

export class PortfolioRepository {
  private portfolioPath = configService.dataPath + '/portfolio.json';
  private lastKnownContents: string | null = null;
  private hasUnsavedChanges = false;

  loadPortfolio(): IStoredPortfolioItem[] {
    try {
      const portfolio = fs.readFileSync(this.portfolioPath, 'utf-8');
      if (!portfolio) {
        fs.writeFileSync(this.portfolioPath, JSON.stringify([], null, 2));
      }
      const parsed = JSON.parse(portfolio) as IStoredPortfolioItem[];
      this.lastKnownContents = portfolio;
      this.hasUnsavedChanges = false;
      return parsed.map(item => ({
        ...item,
        realizedPnl: item.realizedPnl ?? 0,
        transactions: item.transactions ?? [],
      }));
    } catch (error) {
      loggerService.error('Error loading portfolio from file:', error as Error);
      return [];
    }
  }

  portfolioExists(): boolean {
    return fs.existsSync(this.portfolioPath);
  }

  save(portfolio: IStoredPortfolioItem[]): void {
    try {
      loggerService.info('Saving portfolio to file...');
      const contents = JSON.stringify(portfolio, null, 2);
      fs.writeFileSync(this.portfolioPath, contents);
      this.lastKnownContents = contents;
      this.hasUnsavedChanges = false;
      loggerService.info('Portfolio saved to file');
    } catch (error) {
      this.hasUnsavedChanges = true;
      loggerService.error('Error saving portfolio to file:', error as Error);
    }
  }

  /** Back up the exact on-disk file, then replace it atomically, or throw. */
  saveWithBackup(portfolio: IStoredPortfolioItem[]): string {
    const current = fs.readFileSync(this.portfolioPath, 'utf-8');
    if (this.hasUnsavedChanges) {
      throw new Error(
        'Portfolio has unsaved changes; resolve the save error before applying the split'
      );
    }
    if (this.lastKnownContents === null || current !== this.lastKnownContents) {
      throw new Error('Portfolio file changed on disk; reload before applying the split');
    }
    const suffix = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID()}`;
    const backupPath = `${this.portfolioPath}.${suffix}.bak`;
    const tempPath = `${this.portfolioPath}.${suffix}.tmp`;
    fs.copyFileSync(this.portfolioPath, backupPath, fs.constants.COPYFILE_EXCL);
    try {
      if (
        fs.readFileSync(backupPath, 'utf-8') !== current ||
        fs.readFileSync(this.portfolioPath, 'utf-8') !== current
      ) {
        throw new Error(
          'Portfolio file changed while creating the backup; reload before applying the split'
        );
      }
      const contents = JSON.stringify(portfolio, null, 2);
      fs.writeFileSync(tempPath, contents, { flag: 'wx' });
      if (fs.readFileSync(this.portfolioPath, 'utf-8') !== current) {
        throw new Error('Portfolio file changed while saving; reload before applying the split');
      }
      fs.renameSync(tempPath, this.portfolioPath);
      this.lastKnownContents = contents;
    } finally {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    }
    return backupPath;
  }

  watch(onChange: () => void): void {
    try {
      fs.watchFile(this.portfolioPath, { interval: 10000 }, (curr, prev) => {
        if (curr.mtimeMs !== prev.mtimeMs) {
          loggerService.info('Detected change in portfolio file, reloading from disk');
          onChange();
        }
      });
    } catch (err) {
      loggerService.error('Failed to set up file watcher for portfolio data', err as Error);
    }
  }
}

const portfolioRepo = new PortfolioRepository();
export default portfolioRepo;
