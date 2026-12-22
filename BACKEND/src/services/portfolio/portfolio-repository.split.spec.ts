import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PortfolioRepository } from './portfolio-repository.service';

const dirs: string[] = [];
function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'portfolio-split-test-'));
  dirs.push(dir);
  const file = path.join(dir, 'portfolio.json');
  const original = '[\n  {"isin":"ABC","lots":[],"transactions":[]}\n]';
  fs.writeFileSync(file, original);
  const repo = new PortfolioRepository();
  (repo as unknown as { portfolioPath: string }).portfolioPath = file;
  repo.loadPortfolio();
  return { dir, file, original, repo };
}
afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('portfolio split backup', () => {
  it('backs up exact original JSON before replacing it and retains unique backups', () => {
    const { file, original, repo } = setup();
    const first = repo.saveWithBackup([]);
    expect(fs.readFileSync(first, 'utf8')).toBe(original);
    expect(fs.readFileSync(file, 'utf8')).toBe('[]');
    const second = repo.saveWithBackup([]);
    expect(first).not.toBe(second);
    expect(fs.readFileSync(second, 'utf8')).toBe('[]');
  });

  it('does not replace the portfolio when backup fails', () => {
    const { file, original, repo } = setup();
    vi.spyOn(fs, 'copyFileSync').mockImplementation(() => {
      throw new Error('backup failed');
    });
    expect(() => repo.saveWithBackup([])).toThrow('backup failed');
    expect(fs.readFileSync(file, 'utf8')).toBe(original);
  });

  it('keeps the original and the backup when replacement fails', () => {
    const { dir, file, original, repo } = setup();
    vi.spyOn(fs, 'renameSync').mockImplementation(() => {
      throw new Error('save failed');
    });
    expect(() => repo.saveWithBackup([])).toThrow('save failed');
    expect(fs.readFileSync(file, 'utf8')).toBe(original);
    const files = fs.readdirSync(dir);
    expect(files.filter(name => name.endsWith('.bak'))).toHaveLength(1);
    expect(files.filter(name => name.endsWith('.tmp'))).toHaveLength(0);
  });

  it('rejects stale on-disk files without creating a backup or overwriting them', () => {
    const { dir, file, repo } = setup();
    fs.writeFileSync(file, '[ ]');
    expect(() => repo.saveWithBackup([])).toThrow('changed on disk');
    expect(fs.readFileSync(file, 'utf8')).toBe('[ ]');
    expect(fs.readdirSync(dir)).toEqual(['portfolio.json']);
  });
});
