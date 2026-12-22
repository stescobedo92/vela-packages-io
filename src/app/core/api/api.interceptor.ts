import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { Session } from '../auth/session';
import { ApiError } from './api-error';

const SAFE_METHODS = new Set(['GET', 'HEAD']);

/**
 * Marks writes as coming from this site (the registry requires it with cookie sessions), turns every failure into an
 * `ApiError`, and forgets the user when the server says that the session is over.
 */
export const apiInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) {
    return next(request).pipe(catchError((error) => throwError(() => ApiError.from(error))));
  }

  const session = inject(Session);
  const outgoing = SAFE_METHODS.has(request.method)
    ? request
    : request.clone({ setHeaders: { 'X-Vela-Request': '1' } });

  return next(outgoing).pipe(
    catchError((cause) => {
      const error = ApiError.from(cause);
      if (error.status === 401 && !request.url.startsWith('/api/v1/auth/')) {
        // A wrong current password or code also answers 401; only the generic code means "not signed in".
        if (error.code === 'unauthenticated') session.expire();
      }
      return throwError(() => error);
    }),
  );
};
