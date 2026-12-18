import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../environments/environment';

/** Identify API requests so browsers must preflight requests from other origins. */
export const localApiInterceptor: HttpInterceptorFn = (req, next) => {
  const target = new URL(req.url, window.location.origin);
  const api = new URL(
    environment.apiUrl || window.location.origin,
    window.location.origin
  );
  if (
    target.origin === api.origin &&
    (target.pathname === '/api' || target.pathname.startsWith('/api/'))
  ) {
    return next(req.clone({ setHeaders: { 'X-Portfolio-Client': '1' } }));
  }
  return next(req);
};
