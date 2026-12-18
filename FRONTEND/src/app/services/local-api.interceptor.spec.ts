import { HttpRequest, HttpResponse } from '@angular/common/http';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { localApiInterceptor } from './local-api.interceptor';

describe('localApiInterceptor', () => {
  it('adds the local client header to portfolio API requests', () => {
    const next = vi.fn((_request: HttpRequest<unknown>) => of(new HttpResponse()));
    localApiInterceptor(
      new HttpRequest('GET', 'http://127.0.0.1:3000/api/portfolio'),
      next
    );
    expect(next.mock.calls[0][0].headers.get('X-Portfolio-Client')).toBe('1');
  });

  it('does not send the header to other hosts or unrelated paths', () => {
    const next = vi.fn((_request: HttpRequest<unknown>) => of(new HttpResponse()));
    localApiInterceptor(
      new HttpRequest('GET', 'https://example.com/api/portfolio'),
      next
    );
    localApiInterceptor(new HttpRequest('GET', 'http://127.0.0.1:3000/elsewhere'), next);
    expect(next.mock.calls[0][0].headers.has('X-Portfolio-Client')).toBe(false);
    expect(next.mock.calls[1][0].headers.has('X-Portfolio-Client')).toBe(false);
  });
});
