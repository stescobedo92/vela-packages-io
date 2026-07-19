import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/home/home').then((m) => m.Home),
    title: 'Vela Packages',
  },
  {
    path: 'packages',
    loadComponent: () => import('./features/packages/packages').then((m) => m.Packages),
    title: 'Packages · Vela Packages',
  },
  {
    path: 'packages/:id',
    loadComponent: () =>
      import('./features/package-detail/package-detail').then((m) => m.PackageDetail),
    title: 'Package · Vela Packages',
  },
  {
    path: 'publish',
    loadComponent: () => import('./features/publish/publish').then((m) => m.Publish),
    title: 'Upload · Vela Packages',
  },
  {
    path: 'stats',
    loadComponent: () => import('./features/stats/stats').then((m) => m.Stats),
    title: 'Statistics · Vela Packages',
  },
  {
    path: 'docs',
    loadComponent: () => import('./features/docs/docs').then((m) => m.Docs),
    title: 'Docs · Vela Packages',
  },
  {
    path: 'profiles/:handle',
    loadComponent: () => import('./features/profile/profile').then((m) => m.Profile),
    title: 'Profile · Vela Packages',
  },
  { path: '**', redirectTo: '' },
];
