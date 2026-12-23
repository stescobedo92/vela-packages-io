import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SiteInfo } from '../core/site';

@Component({
  selector: 'app-site-footer',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer class="wrap">
      <nav aria-label="Footer" i18n-aria-label>
        <a routerLink="/docs" fragment="install" i18n>Install packages</a>
        <a routerLink="/docs" fragment="publish" i18n>Publish packages</a>
        <a routerLink="/docs" fragment="security" i18n>Security</a>
        <a routerLink="/docs" fragment="rules" i18n>Rules</a>
        <a href="https://stescobedo92.github.io/VelaMiniCompiler/" i18n>The Vela language</a>
        <a href="https://github.com/stescobedo92/vela-packages-io" i18n>Source code</a>
      </nav>
      @if (!info.hasServer) {
        <p class="soft" i18n>This is the read-only copy of the gallery.</p>
      }
    </footer>
  `,
  styles: `
    :host { border-top: 1px solid var(--line); background: var(--sunken); }
    footer { display: grid; gap: var(--s3); padding-block: var(--s5); font-size: var(--t-s); }
    nav { display: flex; flex-wrap: wrap; gap: var(--s2) var(--s5); }
    a { padding-block: var(--s1); color: var(--ink); }
  `,
})
export class SiteFooter {
  protected readonly info = inject(SiteInfo);
}
