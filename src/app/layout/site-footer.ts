import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SiteInfo } from '../core/site';

@Component({
  selector: 'app-site-footer',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer class="wrap">
      <div class="grid">
        <div class="brand">
          <div class="logo">
            <span class="mark" aria-hidden="true">
              <svg viewBox="0 0 28 28">
                <path class="main" d="M15 1v22h12z" />
                <path class="jib" d="M12 7v16H1z" />
              </svg>
            </span>
            <strong>Vela Packages</strong>
            <span class="mode">
              @if (info.hasServer) {
                <ng-container i18n>Live Registry</ng-container>
              } @else {
                <ng-container i18n>Read-only Mirror</ng-container>
              }
            </span>
          </div>
          <p class="soft" i18n>
            Official package gallery for the Vela programming language. End-to-end signed libraries and command-line tools.
          </p>
        </div>

        <div class="col">
          <p class="col__head" i18n>Documentation</p>
          <nav aria-label="Footer" i18n-aria-label>
            <a routerLink="/docs" fragment="install" i18n>Install packages</a>
            <a routerLink="/docs" fragment="publish" i18n>Publish packages</a>
            <a routerLink="/docs" fragment="security" i18n>Security</a>
            <a routerLink="/docs" fragment="rules" i18n>Rules</a>
          </nav>
        </div>

        <div class="col">
          <p class="col__head" i18n>Ecosystem</p>
          <nav aria-label="Ecosystem" i18n-aria-label>
            <a routerLink="/packages" i18n>Browse all packages</a>
            @if (info.hasServer) {
              <a routerLink="/stats" i18n>Statistics</a>
            }
            <a href="https://stescobedo92.github.io/VelaMiniCompiler/" i18n>The Vela language</a>
            <a href="https://github.com/stescobedo92/vela-packages-io" i18n>Source code</a>
          </nav>
        </div>
      </div>
    </footer>
  `,
  styles: `
    :host { border-top: 1px solid var(--line); background: var(--sunken); }
    footer { padding-block: var(--s6) var(--s7); font-size: var(--t-s); }
    .grid { display: grid; gap: var(--s6); }
    .brand { display: grid; align-content: start; gap: var(--s3); max-width: 24rem; }
    .logo { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s2); font-size: var(--t-m); }
    .mark {
      display: inline-flex; width: 1.85rem; height: 1.85rem; padding: 0.25rem;
      border-radius: 7px; background: #0d1b33;
    }
    .mark svg { width: 100%; height: 100%; }
    .main { fill: var(--flag-yellow); }
    .jib { fill: #ffffff; }
    .mode {
      padding: 0.1rem 0.5rem; border: 1px solid var(--line); border-radius: 999px;
      background: var(--raised); color: var(--ink-soft); font-size: var(--t-xs); font-weight: 600;
    }
    .col { display: grid; align-content: start; gap: var(--s3); }
    .col__head {
      color: var(--ink); font-size: var(--t-xs); font-weight: 700;
      letter-spacing: 0.06em; text-transform: uppercase;
    }
    nav { display: grid; gap: var(--s2); justify-items: start; }
    a { padding-block: 0.1rem; color: var(--ink-soft); text-decoration: none; }
    a:hover { color: var(--link); text-decoration: underline; }
    @media (min-width: 52rem) {
      .grid { grid-template-columns: minmax(16rem, 1.5fr) 1fr 1fr; }
    }
  `,
})
export class SiteFooter {
  protected readonly info = inject(SiteInfo);
}
