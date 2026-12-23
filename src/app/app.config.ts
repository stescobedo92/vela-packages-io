import { provideHttpClient, withInterceptors, withNoXsrfProtection } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZoneChangeDetection } from '@angular/core';
import { TitleStrategy, provideRouter, withComponentInputBinding, withInMemoryScrolling, withNavigationErrorHandler } from '@angular/router';
import { routes } from './app.routes';
import { apiInterceptor } from './core/api/api.interceptor';
import { SiteTitle } from './core/site-title';
import { reloadStalePage } from './core/stale-page';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    // Scrolling is handled in App: changing a tab or a filter must not jump to the top.
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling(), withNavigationErrorHandler((error) => reloadStalePage(error))),
    // The registry checks the Origin header and `X-Vela-Request` instead of a token cookie.
    provideHttpClient(withInterceptors([apiInterceptor]), withNoXsrfProtection()),
    { provide: TitleStrategy, useClass: SiteTitle },
  ],
};
