import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth';

/** An expired or invalid admin token (401) sends the admin back to the login page. */
export const unauthorizedInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        req.url.startsWith('/api') &&
        !req.url.startsWith('/api/auth/login') &&
        auth.isAuthenticated()
      ) {
        auth.logout();
        void router.navigate(['/admin/login']);
      }
      return throwError(() => error);
    })
  );
};
