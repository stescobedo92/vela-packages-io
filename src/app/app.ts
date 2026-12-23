import { ViewportScroller } from '@angular/common';
import { ChangeDetectionStrategy, Component, DOCUMENT, ElementRef, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationSkipped, Router, RouterOutlet, Scroll } from '@angular/router';
import { filter } from 'rxjs';
import { Session } from './core/auth/session';
import { SiteFooter } from './layout/site-footer';
import { SiteHeader } from './layout/site-header';
import { ConfirmDialog } from './shared/confirm';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, SiteHeader, SiteFooter, ConfirmDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="skip" href="#main" (click)="skip($event)" i18n>Skip to content</a>
    <app-site-header />
    <main #main id="main" tabindex="-1"><router-outlet /></main>
    <app-site-footer />
    <app-confirm-dialog />
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 100dvh; }
    /* The footer starts below the first screen, so it does not move when the content arrives. */
    main { flex: 1; min-height: 100svh; }
    .skip {
      position: absolute; z-index: 60; left: var(--s4); top: var(--s2); padding: var(--s2) var(--s4);
      background: var(--flag-yellow); color: var(--flag-ink); font-weight: 600; translate: 0 -200%;
    }
    .skip:focus { translate: 0; }
  `,
})
export class App {
  private readonly document = inject(DOCUMENT);
  private readonly scroller = inject(ViewportScroller);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  private path: string | null = null;

  constructor() {
    inject(Session).resume().subscribe({ error: () => undefined });

    const router = inject(Router);
    router.events
      .pipe(
        filter((event): event is Scroll => event instanceof Scroll),
        takeUntilDestroyed(),
      )
      .subscribe((event) => this.arrive(event));
  }

  protected skip(event: Event): void {
    // With <base href>, "#main" alone would open the home page.
    event.preventDefault();
    this.main().nativeElement.focus();
  }

  /** Decides where the page and the focus go after a navigation. */
  private arrive({ routerEvent, position, anchor }: Scroll): void {
    if (routerEvent instanceof NavigationSkipped) {
      if (anchor) this.showAnchor(anchor);
      return;
    }
    const url = (routerEvent as NavigationEnd).urlAfterRedirects;
    const [path] = url.split(/[?#]/);
    const first = this.path === null;
    const changed = this.path !== path;
    this.path = path;

    if (position) return this.restore(position);
    if (anchor) return this.showAnchor(anchor);
    // Changing a tab or a filter stays where it is; the results' own page links ask to go up.
    if (!changed || first) return;
    this.scroller.scrollToPosition([0, 0], { behavior: 'instant' });
    this.main().nativeElement.focus({ preventScroll: true });
  }

  private showAnchor(id: string): void {
    setTimeout(() => this.document.getElementById(id)?.scrollIntoView());
  }

  /** Going back: the page is short until its data arrives, so this tries for a moment. */
  private restore(position: [number, number], attempts = 20): void {
    this.scroller.scrollToPosition(position, { behavior: 'instant' });
    if (attempts > 0 && this.scroller.getScrollPosition()[1] < position[1] - 1) {
      setTimeout(() => this.restore(position, attempts - 1), 50);
    }
  }
}
