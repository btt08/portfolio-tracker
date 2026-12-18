import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import cors from 'cors';
import { request, Server } from 'http';
import { localApiSecurity } from './local-api-security';

let server: Server;
let port: number;

function send(
  method: string,
  headers: Record<string, string> = {}
): Promise<{ status: number; headers: Record<string, string | string[] | undefined> }> {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: '127.0.0.1',
        port,
        path: '/api/portfolio',
        method,
        headers: { Host: '127.0.0.1:3000', ...headers },
      },
      res => {
        res.resume();
        res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers }));
      }
    );
    req.on('error', reject);
    req.end();
  });
}

beforeAll(async () => {
  const app = express();
  app.use(localApiSecurity(3000));
  app.use(cors({ origin: true, allowedHeaders: ['Content-Type', 'X-Portfolio-Client'] }));
  app.get('/api/portfolio', (_, res) => res.json({ ok: true }));
  app.post('/api/portfolio', (_, res) => res.json({ ok: true }));
  server = await new Promise<Server>(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  port = (server.address() as { port: number }).port;
});

afterAll(
  async () =>
    new Promise<void>((resolve, reject) =>
      server.close(error => (error ? reject(error) : resolve()))
    )
);

describe('local API security', () => {
  it('allows the configured frontend to make API requests', async () => {
    const response = await send('GET', {
      Origin: 'http://localhost:4200',
      'X-Portfolio-Client': '1',
    });
    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:4200');
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('permits a trusted CORS preflight without the client header', async () => {
    const response = await send('OPTIONS', {
      Origin: 'http://localhost:4200',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type,x-portfolio-client',
    });
    expect(response.status).toBe(204);
  });

  it('blocks untrusted origins, forged hosts and requests without the required header', async () => {
    expect(
      (await send('GET', { Origin: 'https://evil.example', 'X-Portfolio-Client': '1' })).status
    ).toBe(403);
    expect(
      (
        await send('OPTIONS', {
          Origin: 'https://evil.example',
          'Access-Control-Request-Method': 'POST',
        })
      ).status
    ).toBe(403);
    expect(
      (await send('GET', { Host: 'evil.example:3000', 'X-Portfolio-Client': '1' })).status
    ).toBe(403);
    expect(
      (await send('GET', { Host: 'localhost.evil.example:3000', 'X-Portfolio-Client': '1' })).status
    ).toBe(403);
    expect((await send('GET', { Origin: 'null', 'X-Portfolio-Client': '1' })).status).toBe(403);
    expect((await send('GET')).status).toBe(403);
    expect((await send('POST', { Origin: 'http://localhost:4200' })).status).toBe(403);
    expect((await send('OPTIONS')).status).toBe(403);
  });
});
