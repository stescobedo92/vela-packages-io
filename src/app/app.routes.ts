import { Routes } from '@angular/router';
import { administrator, serverOnly, signedIn, signedOut } from './core/auth/guards';

export const routes: Routes = [
  { path: '', pathMatch: 'full', loadComponent: () => import('./pages/home').then((m) => m.Home) },
  { path: 'packages', loadComponent: () => import('./pages/search').then((m) => m.Search) },
  { path: 'packages/:id', loadComponent: () => import('./pages/package').then((m) => m.PackagePage) },
  { path: 'packages/:id/:version', loadComponent: () => import('./pages/package').then((m) => m.PackagePage) },
  { path: 'docs', title: $localize`Docs`, loadComponent: () => import('./pages/docs').then((m) => m.Docs) },
  { path: 'upload', title: $localize`Publish a package`, loadComponent: () => import('./pages/upload').then((m) => m.Upload) },
  { path: 'publish', redirectTo: 'upload' },
  {
    path: '',
    canMatch: [serverOnly],
    children: [
      { path: 'stats', title: $localize`Statistics`, loadComponent: () => import('./pages/stats').then((m) => m.Stats) },
      { path: 'profiles/:handle', loadComponent: () => import('./pages/profile').then((m) => m.Profile) },
      { path: 'login', title: $localize`Sign in`, canActivate: [signedOut], loadComponent: () => import('./pages/login').then((m) => m.Login) },
      { path: 'register', title: $localize`Register`, canActivate: [signedOut], loadComponent: () => import('./pages/register').then((m) => m.Register) },
      { path: 'report/:id', title: $localize`Report a package`, canActivate: [signedIn], loadComponent: () => import('./pages/report').then((m) => m.Report) },
      {
        path: 'account',
        canActivate: [signedIn],
        loadComponent: () => import('./pages/account/account-frame').then((m) => m.AccountFrame),
        children: [
          { path: '', pathMatch: 'full', title: $localize`Account settings`, loadComponent: () => import('./pages/account/settings').then((m) => m.Settings) },
          { path: 'packages', title: $localize`Your packages`, loadComponent: () => import('./pages/account/my-packages').then((m) => m.MyPackages) },
          { path: 'packages/:id', title: $localize`Manage a package`, loadComponent: () => import('./pages/account/manage').then((m) => m.Manage) },
          { path: 'api-keys', title: $localize`API keys`, loadComponent: () => import('./pages/account/api-keys').then((m) => m.ApiKeys) },
          { path: 'invitations', title: $localize`Invitations`, loadComponent: () => import('./pages/account/invitations').then((m) => m.Invitations) },
        ],
      },
      {
        path: 'admin',
        canActivate: [signedIn, administrator],
        loadComponent: () => import('./pages/account/account-frame').then((m) => m.AccountFrame),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'reports' },
          { path: 'prefixes', title: $localize`Reserved prefixes`, loadComponent: () => import('./pages/admin/prefixes').then((m) => m.Prefixes) },
          { path: 'reports', title: $localize`Reports`, loadComponent: () => import('./pages/admin/reports').then((m) => m.Reports) },
        ],
      },
    ],
  },
  { path: '**', title: $localize`Page not found`, loadComponent: () => import('./pages/not-found').then((m) => m.NotFound) },
];
