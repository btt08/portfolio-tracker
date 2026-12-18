import fs from 'fs';
import path from 'path';
import { createHash } from 'crypto';
import { IStoredPortfolioItem } from '../interfaces/portfolio.interface';
import { repairFifoTransfers } from '../services/portfolio/fifo-repair.service';

function main(): void {
  const [inputArg, outputArg, isin, date, ...extra] = process.argv.slice(2);
  if (!inputArg || !outputArg || !isin || !date || extra.length) {
    throw new Error(
      'Usage: npm run repair-fifo -- <input.json> <new-output.json> <source-isin> <YYYY-MM-DD>'
    );
  }
  const input = path.resolve(inputArg);
  const output = path.resolve(outputArg);
  if (input.toLowerCase() === output.toLowerCase())
    throw new Error('Input and output must be different files');
  const original = fs.readFileSync(input);
  const items = JSON.parse(original.toString('utf8')) as IStoredPortfolioItem[];
  if (!Array.isArray(items)) throw new Error('Input must be a portfolio array');
  const repaired = repairFifoTransfers(items, isin, date);
  // Never overwrite an existing file; the live input is never modified.
  fs.writeFileSync(output, JSON.stringify(repaired, null, 2) + '\n', { flag: 'wx' });
  console.log(`Input SHA-256: ${createHash('sha256').update(original).digest('hex')}`);
  console.log(`Repaired copy written to: ${output}`);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
