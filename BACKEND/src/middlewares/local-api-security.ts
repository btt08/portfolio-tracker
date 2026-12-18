import { NextFunction, Request, Response } from 'express';

export const CLIENT_HEADER = 'x-portfolio-client';
export const CLIENT_HEADER_VALUE = '1';

/** Local browser protection, not authentication for a public deployment. */
export function localApiSecurity(port: number) {
  const allowedHosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`]);
  const allowedOrigins = new Set([
    'http://localhost:4200',
    'http://127.0.0.1:4200',
    `http://localhost:${port}`,
    `http://127.0.0.1:${port}`,
  ]);

  return (req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');

    if (!allowedHosts.has((req.headers.host || '').toLowerCase())) {
      res.status(403).json({ success: false, message: 'Untrusted host' });
      return;
    }
    const origin = req.get('Origin');
    if (origin && !allowedOrigins.has(origin)) {
      res.status(403).json({ success: false, message: 'Untrusted origin' });
      return;
    }
    if (req.method === 'OPTIONS') {
      if (!origin) {
        res.status(403).json({ success: false, message: 'Origin required' });
        return;
      }
      next();
      return;
    }
    if (req.get(CLIENT_HEADER) !== CLIENT_HEADER_VALUE) {
      res.status(403).json({ success: false, message: 'Client header required' });
      return;
    }
    next();
  };
}
