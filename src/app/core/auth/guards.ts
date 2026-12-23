import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { APP_CONFIG } from '../config/app-config';
import { internalPath } from '../util/urls';
import { Session } from './session';

/** Routes that need the registry server do not exist in the read-only gallery. */
export const serverOnly: CanMatchFn = () => inject(APP_CONFIG).feed === 'server';

export const signedIn: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  const toLogin = () => router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  return inject(Session)
    .ensure()
    .pipe(
      map((me) => (me ? true : toLogin())),
      catchError(() => of(toLogin())),
    );
};

/** Hides the administration pages; the server is what actually refuses the requests. */
export const administrator: CanActivateFn = () => {
  const router = inject(Router);
  return inject(Session)
    .ensure()
    .pipe(
      map((me) => (me?.isAdmin ? true : router.createUrlTree(['/']))),
      catchError(() => of(router.createUrlTree(['/']))),
    );
};

/** Sends people who are already signed in on to where they were going. */
export const signedOut: CanActivateFn = (route) => {
  const router = inject(Router);
  return inject(Session)
    .resume()
    .pipe(
      map((me) =>
        me ? router.parseUrl(internalPath(route.queryParamMap.get('returnUrl'), '/account')) : true,
      ),
      catchError(() => of(true)),
    );
};
