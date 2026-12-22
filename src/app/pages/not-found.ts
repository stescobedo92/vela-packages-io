import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SearchBox } from '../shared/search-box';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, SearchBox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap page">
      <h1 i18n>This page does not exist</h1>
      <p i18n>The address may be misspelled, or the page moved. Search for a package or go to the <a routerLink="/">home page</a>.</p>
      <app-search-box inputId="lost-search" />
    </div>
  `,
  styles: `
    .page { display: grid; gap: var(--s5); }
    app-search-box { max-width: 40rem; }
  `,
})
export class NotFound {}
