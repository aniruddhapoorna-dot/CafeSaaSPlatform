import { HttpInterceptorFn } from '@angular/common/http';

/**
 * Adds the tenant header and, for a logged-in admin, the JWT bearer token.
 * Only same-origin API calls (/api/...) are touched, so the token never leaks elsewhere.
 *
 * Tenant resolution:
 *  - logged-in admin  -> tenant saved at login (localStorage); the server ignores the header anyway
 *  - customer (QR)    -> tenant from the QR route (sessionStorage, per tab)
 */
export const tenantInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api')) {
    return next(req);
  }

  const token = localStorage.getItem('admin_token');
  const tenantId =
    (token ? localStorage.getItem('tenantId') : null) ?? sessionStorage.getItem('tenantId');

  const headers: Record<string, string> = {};
  if (tenantId) {
    headers['X-Tenant-ID'] = tenantId;
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return Object.keys(headers).length ? next(req.clone({ setHeaders: headers })) : next(req);
};
