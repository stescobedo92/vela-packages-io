import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap page">
      <h1 i18n>This page does not exist</h1>
      <p i18n>The address may be misspelled, or the page moved. Search for a package at the top, or start again from one of these pages.</p>
      <p class="form__actions">
        <a class="btn" routerLink="/packages" i18n>All packages</a>
        <a class="btn" routerLink="/docs" i18n>Docs</a>
      </p>
    </div>
  `,
  styles: '.page { display: grid; gap: var(--s5); }',
})
export class NotFound {}
