import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { Session } from '../core/auth/session';
import { SiteInfo } from '../core/site';
import { Theme } from '../core/theme';
import { Icon } from '../shared/icon';
import { SearchBox } from '../shared/search-box';

@Component({
  selector: 'app-site-header',
  imports: [RouterLink, RouterLinkActive, Icon, SearchBox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './site-header.html',
  styleUrl: './site-header.scss',
})
export class SiteHeader {
  private readonly router = inject(Router);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly theme = inject(Theme);
  protected readonly session = inject(Session);
  protected readonly info = inject(SiteInfo);

  protected readonly menu = signal<'none' | 'site' | 'account'>('none');

  private readonly path = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      // Until the first page is ready, so that the search field does not appear later and move the page.
      startWith(inject(Location).path() || '/'),
      map((url) => url.split(/[?#]/)[0]),
    ),
    { requireSync: true },
  );
  /** The home and results pages have their own search field, bigger or with filters. */
  protected readonly showsSearch = computed(() => {
    const path = this.path();
    return path !== '/' && path !== '/packages';
  });
  protected readonly returnUrl = computed(() => {
    const path = this.path();
    return !['/', '/login', '/register'].includes(path) ? { returnUrl: path } : {};
  });

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationStart),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.menu.set('none'));
  }

  protected toggle(menu: 'site' | 'account'): void {
    this.menu.update((open) => (open === menu ? 'none' : menu));
  }

  @HostListener('keydown.escape')
  protected escape(): void {
    const open = this.menu();
    if (open === 'none') return;
    this.menu.set('none');
    this.element.querySelector<HTMLElement>(`[data-menu="${open}"]`)?.focus();
  }

  @HostListener('document:click', ['$event.target'])
  protected clickOutside(target: EventTarget | null): void {
    if (!this.element.contains(target as Node | null)) this.menu.set('none');
  }

  protected signOut(): void {
    this.session.logout().subscribe({
      next: () => void this.router.navigateByUrl('/'),
      error: () => void this.router.navigateByUrl('/account'),
    });
  }
}
